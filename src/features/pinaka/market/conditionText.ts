import type {Condition,MarketGraph,Ontology} from './types';
/** Display only: all predicate execution remains in the Python ontology. */
export function conditionText(condition:Condition,graph:MarketGraph,ontology:Ontology|null):string{
  const label=(id?:string)=>graph.objects.find(item=>item.id===id)?.name||id||'Unspecified object';
  const render=(item:Condition):string=>{
    if(item.op==='manual')return item.text||'Not evaluated';
    if(item.op==='not')return `NOT (${item.arg?render(item.arg):'Not evaluated'})`;
    if(item.args)return `(${item.args.map(render).join(item.op==='sequence'?' → ':` ${item.op.toUpperCase()} `)})${item.withinSeconds!=null?` within ${item.withinSeconds}s`:''}`;
    if(item.op==='event')return `${label(item.objectId)} · ${item.method||'Choose event'}${item.withinSeconds!=null?` within ${item.withinSeconds}s`:''}`;
    if(item.op==='relationship')return `${label(item.sourceId)} → ${ontology?.relationshipTypes.find(relation=>relation.id===item.type)?.label||item.type||'Relationship'} → ${label(item.targetId)} · ${item.status||'Active'}`;
    const object=graph.objects.find(object=>object.id===item.objectId);
    const field=ontology?.objectTypes.find(definition=>definition.id===object?.type)?.groups.flatMap(group=>group.fields).find(field=>`properties.${field.id}`===item.field)?.label||item.field;
    const operators:Record<string,string>={eq:'=',ne:'≠',gt:'>',gte:'≥',lt:'<',lte:'≤',in:'in'};
    return `${label(item.objectId)} · ${field||'Choose field'} ${operators[item.operator||'']||'?'} ${String(item.value??'…')}`;
  };
  return render(condition);
}
