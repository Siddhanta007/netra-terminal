import type { TradeCard } from '@/features/trades/types';
import { conditionText } from './conditionText';
import type { Condition, MarketGraph, MarketObject, Ontology, PropertyValue } from './types';

export function setupReference(graph: MarketGraph, setupId: string, role: string) {
  const link = graph.relationships.find(edge => edge.type === role && edge.targetId === setupId && edge.status === 'Active');
  return graph.objects.find(object => object.id === link?.sourceId);
}

export function setupCondition(value: PropertyValue | undefined, graph: MarketGraph, ontology: Ontology | null) {
  if (value && typeof value === 'object' && !Array.isArray(value)) return conditionText(value as Condition, graph, ontology);
  return typeof value === 'string' ? value : '';
}

export function describeSetupTrigger(setup: MarketObject, trigger: MarketObject | undefined, graph: MarketGraph, ontology: Ontology | null,
  explicitInvalidation: MarketObject | null | undefined = setupReference(graph,setup.id,'invalidation_reference')) {
  const invalidationSource = explicitInvalidation ?? trigger;
  const side = setup.properties.direction;
  const boundary = side === 'Long'
    ? invalidationSource?.lowerPrice ?? invalidationSource?.upperPrice
    : invalidationSource?.upperPrice ?? invalidationSource?.lowerPrice;
  const invalidation = invalidationSource?.type === 'pattern'
    ? setupCondition(invalidationSource.properties.invalidation,graph,ontology)
    : invalidationSource?.type === 'zone' && (side === 'Long' || side === 'Short')
      ? `Acceptance ${side === 'Long' ? 'below' : 'above'} ${boundary ?? (side === 'Long' ? 'the lower boundary' : 'the upper boundary')}`
      : setupCondition(setup.properties.invalidation,graph,ontology);
  return {
    trigger: trigger?.type === 'pattern' ? setupCondition(trigger.properties.confirmation,graph,ontology)
      : trigger?.type === 'zone' ? String(setup.properties.triggerInteraction || '')
      : setupCondition(setup.properties.entry,graph,ontology),
    invalidation,
  };
}

export function setupTradeDefaults(setup: MarketObject, graph: MarketGraph): NonNullable<TradeCard['setupPlanSnapshot']>['values'] {
  const plan = setup.properties;
  const contract = plan.instrumentType === 'Options' || plan.instrumentType === 'Futures';
  const side = contract ? plan.executionSide : plan.direction === 'Long' ? 'BUY' : plan.direction === 'Short' ? 'SELL' : undefined;
  const objective=setupReference(graph,setup.id,'objective_for');
  const objectiveLine=objective && (objective.lowerPrice==null || objective.upperPrice==null || Number(objective.lowerPrice)===Number(objective.upperPrice))
    ? Number(objective.lowerPrice??objective.upperPrice)
    : undefined;
  const chartTarget=Number.isFinite(objectiveLine) && (!plan.underlyingAsset || plan.underlyingAsset===graph.market.asset) ? objectiveLine : undefined;
  const price = (value: PropertyValue | undefined) => typeof value === 'number' ? String(value) : '';
  return {
    underlyingAsset: typeof plan.underlyingAsset === 'string' ? plan.underlyingAsset : '',
    setupSpotPrice: price(plan.spotPrice),
    instrumentKind: contract ? 'CONTRACT' : 'UNDERLYING',
    assetSuffix: contract ? [plan.contractExpiry, plan.instrumentType === 'Options' ? price(plan.strike) : undefined, plan.instrumentType === 'Options' ? plan.optionRight : 'FUT'].filter(Boolean).join(' ') : '',
    ...(side === 'BUY' || side === 'SELL' ? {side} : {}),
    entry: price(plan.plannedEntry),
    sl: price(plan.plannedStop),
    t1: price(plan.plannedTarget ?? (contract ? undefined : plan.objectivePrice ?? chartTarget)),
  };
}

export function snapshotSetupPlan(setup: MarketObject, graph: MarketGraph, ontology: Ontology | null): NonNullable<TradeCard['setupPlanSnapshot']> {
  const trigger = setupReference(graph,setup.id,'entry_reference');
  const objective = setupReference(graph,setup.id,'objective_for');
  const values = setupTradeDefaults(setup,graph);
  return {
    values,
    ...(objective&&values.t1&&setup.properties.plannedTarget==null&&setup.properties.objectivePrice==null ? {targetSourceId:objective.id} : {}),
    rules:JSON.stringify([setup.properties.strategyId,setup.properties.strategyVersion,setup.properties.variantId,trigger?.id,setupReference(graph,setup.id,'invalidation_reference')?.id,objective?.id,describeSetupTrigger(setup,trigger,graph,ontology)]),
  };
}

export const setupPlanFields = [
  ['underlyingAsset','Asset'], ['setupSpotPrice','Spot price'], ['instrumentKind','Instrument'], ['assetSuffix','Contract'],
  ['side','Execution side'], ['entry','Entry'], ['sl','Stop'], ['t1','Target'],
] as const;

export function setupStrategy(setup: MarketObject): TradeCard['strategy'] {
  const {strategyId,strategyVersion}=setup.properties;
  return typeof strategyId==='string'&&strategyId&&typeof strategyVersion==='string'&&strategyVersion
    ? {strategy_id:strategyId,version:strategyVersion} : undefined;
}

export function inheritLinkedSetup(card: TradeCard, setup: MarketObject, plan: NonNullable<TradeCard['setupPlanSnapshot']>): Partial<TradeCard> {
  const untouched = card.side==='BUY' && card.instrumentKind==='UNDERLYING'
    && ![card.underlyingAsset,card.assetSuffix,card.entry,card.sl,card.t1,card.notes].some(Boolean);
  const values = Object.fromEntries(setupPlanFields
    .filter(([key])=>plan.values[key] && (untouched || !card[key]))
    .map(([key])=>[key,plan.values[key]]));
  return {...values,setupId:setup.id,setupPlanSnapshot:plan,strategy:card.strategy??setupStrategy(setup)};
}

export function refreshSetupPlan(card: TradeCard, latestPlan: NonNullable<TradeCard['setupPlanSnapshot']>): Partial<TradeCard> {
  const snapshot = card.setupPlanSnapshot;
  if (!snapshot || card.entryLocked || card.closed || card.positionId) return {};
  const unchanged = setupPlanFields.filter(([key])=>(
    snapshot.values[key]===undefined ? !card[key] : card[key]===snapshot.values[key]
  ));
  const values = Object.fromEntries(unchanged.map(([key])=>[key,latestPlan.values[key] ?? '']));
  return {...values,setupPlanSnapshot:latestPlan};
}
