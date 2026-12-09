import {useMarketMap} from './MarketMapContext';
import ConditionEditor from './ConditionEditor';
import {conditionText} from './conditionText';
import type {Condition,PropertyField,PropertyValue} from './types';

const swingProgressionLabels: Record<string, string> = {
  'Sequential Higher Highs and Higher Lows': 'HH / HL',
  'Sequential Lower Highs and Lower Lows': 'LH / LL',
  'Higher Highs with Weakening Higher Lows': 'HH / Weakening HL',
  'Lower Lows with Strengthening Lower Highs': 'LL / Strengthening LH',
  'Equal or Near-Equal High Cluster': 'EQH / Near EQH',
  'Equal or Near-Equal Low Cluster': 'EQL / Near EQL',
  'Alternating Extremes': 'Alternating',
  'Compressing Structural Swings': 'Compression',
  'No Established Sequence': 'No sequence',
};

export default function PropertyInput({field,value,excludeObjectId,onChange}:{field:PropertyField;value?:PropertyValue;excludeObjectId?:string;onChange:(value:PropertyValue)=>void}){
  const {graph,ontology}=useMarketMap();
  if(field.derived)return <p className="pm-view-muted">{value==null?'Calculated from recorded events or connected market data.':String(value)}</p>;
  if (field.kind === 'condition' && field.compactInput) {
    const condition = typeof value === 'object' && !Array.isArray(value) ? value : undefined;
    if (condition && condition.op !== 'manual') {
      return <div><p>{conditionText(condition, graph, ontology)}</p>
        <button type="button" className="pm-button" onClick={()=>onChange({op:'manual',text:conditionText(condition,graph,ontology)})}>Use text instead</button>
      </div>;
    }
    return <input aria-label={field.label} value={condition?.text ?? (typeof value === 'string' ? value : '')}
      onChange={event=>onChange(event.target.value ? {op:'manual',text:event.target.value} : '')}/>;
  }
  if(field.kind==='condition')return <ConditionEditor value={typeof value==='object'&&!Array.isArray(value)?value as Condition:typeof value==='string'?{op:'manual',text:value}:undefined} onChange={onChange}/>;
  if(field.kind==='select')return <div className="pm-choices" role="group" aria-label={field.label}>{field.options?.map(option=>{
    const label = field.optionLabels?.[option] ?? (field.id === 'pinakaH02SwingProgression' ? swingProgressionLabels[option] : undefined) ?? option;
    return <button type="button" key={option} title={label === option ? undefined : option} aria-pressed={value===option} onClick={()=>onChange(value===option?'':option)}>{label}</button>;
  })}</div>;
  if(['objectReference','zoneReference'].includes(field.kind))return <select aria-label={field.label} value={String(value||'')} onChange={event=>onChange(event.target.value)}><option value="">No reference</option>{graph.objects.filter(object=>object.id!==excludeObjectId&&((field.referenceTypes|| (field.kind==='zoneReference'?['zone']:[])).length===0||(field.referenceTypes||['zone']).includes(object.type))).map(object=><option key={object.id} value={object.id}>{object.name} · {object.id}</option>)}</select>;
  if(field.kind==='eventReference')return <select aria-label={field.label} value={String(value||'')} onChange={event=>onChange(event.target.value)}><option value="">No event</option>{graph.objects.flatMap(object=>(object.events||[]).map(event=><option key={event.id} value={event.id}>{object.name} · {event.method} · {event.eventTime}</option>))}</select>;
  const numeric=['number','integer'].includes(field.kind);
  const inputValue = field.kind === 'datetime-local' ? String(value??'').slice(0,16) : String(value??'');
  return <><input aria-label={field.label} type={numeric?'number':field.kind==='datetime-local'?'datetime-local':'text'} step={field.kind==='integer'?1:'any'} value={inputValue} onChange={event=>onChange(numeric&&event.target.value!==''?Number(event.target.value):event.target.value)}/>{field.dataRequirement&&<small className="pm-view-muted">Requires {field.dataRequirement.toLowerCase()}. Leave unevaluated when unavailable.</small>}</>;
}
