import {useMarketMap} from './MarketMapContext';
import ConditionEditor from './ConditionEditor';
import type {Condition,PropertyField,PropertyValue} from './types';

export default function PropertyInput({field,value,onChange}:{field:PropertyField;value?:PropertyValue;onChange:(value:PropertyValue)=>void}){
  const {graph}=useMarketMap();
  if(field.derived)return <p className="pm-view-muted">{value==null?'Calculated from recorded events or connected market data.':String(value)}</p>;
  if(field.kind==='condition')return <ConditionEditor value={typeof value==='object'&&!Array.isArray(value)?value as Condition:typeof value==='string'?{op:'manual',text:value}:undefined} onChange={onChange}/>;
  if(field.kind==='select')return <div className="pm-choices" role="group" aria-label={field.label}>{field.options?.map(option=><button type="button" key={option} aria-pressed={value===option} onClick={()=>onChange(value===option?'':option)}>{option}</button>)}</div>;
  if(['objectReference','zoneReference'].includes(field.kind))return <select aria-label={field.label} value={String(value||'')} onChange={event=>onChange(event.target.value)}><option value="">No reference</option>{graph.objects.filter(object=>(field.referenceTypes|| (field.kind==='zoneReference'?['zone']:[])).length===0||(field.referenceTypes||['zone']).includes(object.type)).map(object=><option key={object.id} value={object.id}>{object.name} · {object.id}</option>)}</select>;
  if(field.kind==='eventReference')return <select aria-label={field.label} value={String(value||'')} onChange={event=>onChange(event.target.value)}><option value="">No event</option>{graph.objects.flatMap(object=>(object.events||[]).map(event=><option key={event.id} value={event.id}>{object.name} · {event.method} · {event.eventTime}</option>))}</select>;
  const numeric=['number','integer'].includes(field.kind);
  return <><input aria-label={field.label} type={numeric?'number':field.kind==='datetime-local'?'datetime-local':'text'} step={field.kind==='integer'?1:'any'} value={String(value??'')} onChange={event=>onChange(numeric&&event.target.value!==''?Number(event.target.value):event.target.value)}/>{field.dataRequirement&&<small className="pm-view-muted">Requires {field.dataRequirement.toLowerCase()}. Leave unevaluated when unavailable.</small>}</>;
}
