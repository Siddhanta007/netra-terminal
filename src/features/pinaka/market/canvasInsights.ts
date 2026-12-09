import { describeSetupTrigger, setupReference } from './setupPlan';
import type { MarketGraph, MarketObject, MarketRelationship, Ontology } from './types';

const outgoingOnly = new Set(['originates_during', 'develops_during', 'occurs_during', 'formed_from', 'moves_from', 'moves_toward']);
const outgoingDependencies = new Set(['within', 'uses_strategy', 'references', ...outgoingOnly]);

export function traceSetup(graph: MarketGraph, setupId: string) {
  const objects = new Set([setupId]);
  const edges = new Set<string>();
  const pending = [setupId];
  const byId = new Map(graph.objects.map(object=>[object.id,object]));
  while (pending.length) {
    const current = pending.pop()!;
    for (const edge of graph.relationships) {
      if (edge.status === 'Inactive') continue;
      const next = edge.targetId === current && !outgoingOnly.has(edge.type) ? edge.sourceId
        : edge.sourceId === current && (outgoingDependencies.has(edge.type) || edge.type==='has_leg'&&byId.get(current)?.type==='move') ? edge.targetId : undefined;
      const dependency = next && byId.get(next);
      if (!dependency || dependency.type === 'trade' || dependency.type === 'setup' && dependency.id !== setupId) continue;
      edges.add(edge.id);
      if (!objects.has(dependency.id)) {
        objects.add(dependency.id);
        pending.push(dependency.id);
      }
    }
  }
  for (const edge of graph.relationships) {
    if (edge.sourceId === setupId && edge.type === 'forms_trade' && edge.status !== 'Inactive') {
      edges.add(edge.id);
      objects.add(edge.targetId);
    }
  }
  return {objects,edges};
}

function protectionText(object: MarketObject, links: MarketRelationship[]) {
  const protection = links.filter(edge=>edge.type==='protects'&&edge.targetId===object.id);
  if (protection.some(edge=>edge.status==='Failed') && !protection.some(edge=>edge.status==='Active')) return 'Protection failed';
  const condition = object.properties.protectionCondition;
  return condition === 'Intact' ? 'Protection intact' : condition;
}

export function setupInsight(setup: MarketObject, graph: MarketGraph, ontology: Ontology | null) {
  const trigger = setupReference(graph,setup.id,'entry_reference');
  const invalidation = setupReference(graph,setup.id,'invalidation_reference');
  const rules = describeSetupTrigger(setup,trigger,graph,ontology);
  const trace = traceSetup(graph,setup.id);
  const broken = graph.relationships.find(edge=>trace.edges.has(edge.id)&&edge.type==='protects'&&edge.status==='Failed'
    && !graph.relationships.some(other=>other.type==='protects'&&other.targetId===edge.targetId&&other.status==='Active'));
  const review = broken ? `${graph.objects.find(object=>object.id===broken.sourceId)?.name || 'Protection'} failed · Review setup`
    : setup.reviewRequired ? setup.reviewReasons?.[setup.reviewReasons.length-1]?.reason || 'Review setup' : '';
  if (['Invalidated','Expired','Completed','Archived'].includes(setup.status)) return {message:setup.status,review};
  if (invalidation && ['Failed','Invalidated','Archived'].includes(invalidation.status)) {
    return {message:`${invalidation.name} · ${invalidation.status}`,review:review || 'Review setup'};
  }
  if (trigger && ['Failed','Invalidated','Archived'].includes(trigger.status)) return {message:`${trigger.name} · ${trigger.status}`,review:review || 'Review setup'};
  if (setup.status==='Triggered') return {message:'Trigger recorded',review};
  if (trigger?.type==='pattern' && ['Confirmed','Completed'].includes(trigger.status)) return {message:'Pattern confirmed · Review trigger',review};
  const methods: Record<string,string> = {'Reclaim':'reclaim','Defend':'defend','Accept Beyond':'acceptBeyond'};
  const expected = methods[String(setup.properties.triggerInteraction || '')];
  const referenceTime = setup.chartTime ? Date.parse(setup.chartTime) : Date.parse(setup.createdAt || '');
  const matched = trigger?.type==='zone' && expected && Number.isFinite(referenceTime) && trigger.events?.some(event=>
    event.method===expected && Date.parse(setup.chartTime ? event.eventTime : event.recordedAt)>=referenceTime);
  return {message:matched ? 'Trigger observed · Review'
    : rules.trigger ? `Waiting for ${trigger?.type==='zone' ? rules.trigger.toLowerCase() : rules.trigger}` : 'Choose a trigger',review};
}

export function objectSummary(object: MarketObject, graph: MarketGraph, ontology: Ontology | null) {
  const properties = object.properties;
  const definition = ontology?.objectTypes.find(type=>type.id===object.type);
  const fields = definition?.card?.summaryFields ?? [];
  const swing = String(properties.pinakaH02SwingProgression || '');
  const swingLabel = swing === 'Sequential Higher Highs and Higher Lows' ? 'HH / HL'
    : swing === 'Sequential Lower Highs and Lower Lows' ? 'LH / LL' : swing;
  const values = object.type==='structure' ? [swingLabel,protectionText(object,graph.relationships)]
    : object.type==='campaign' ? [String(properties.identity||'').replace(/^MMC /,''),properties.campaignPhase]
    : object.type==='trap' ? [properties.identity,properties.resolution||properties.mechanism]
    : fields.map(field=>properties[field]);
  return [...new Set(values.filter(value=>typeof value==='string'&&value.trim()).map(String))].slice(0,2).join(' · ');
}
