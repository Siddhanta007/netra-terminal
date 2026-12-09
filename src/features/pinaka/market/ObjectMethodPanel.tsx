import {useState} from 'react';
import {useMarketMap} from './MarketMapContext';
import PropertyInput from './PropertyInput';
import ObjectWorkbenchLayout,{ObjectInformation} from './ObjectWorkbenchLayout';
import type {MarketObject,PropertyValue} from './types';

const localNow=()=>{const date=new Date();return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);};
export default function ObjectMethodPanel({object,initialMethod,onClose,onRecorded,inline=false}:{object:MarketObject;initialMethod?:string;onClose:()=>void;onRecorded?:()=>void;inline?:boolean}){
  const {ontology,graph,operate,busy,saving}=useMarketMap();
  const definition=ontology!.objectTypes.find(item=>item.id===object.type)!;
  const [method,setMethod]=useState(definition.methods.some(item=>item.id===initialMethod)?initialMethod!:'recordObservation');
  const [eventTime,setEventTime]=useState(localNow);
  const [availableAt,setAvailableAt]=useState('');
  const [evidence,setEvidence]=useState('');
  const [relationshipId,setRelationshipId]=useState('');
  const [fieldId,setFieldId]=useState('');
  const [dimensions,setDimensions]=useState<Record<string,PropertyValue>>({});
  const [measurements,setMeasurements]=useState<Record<string,string|number>>({});
  const [related,setRelated]=useState<string[]>([]);
  const methodDefinition = definition.methods.find(item => item.id === method);
  const availableFields = definition.groups.filter(group => !group.legacy && !group.propertiesOnly).flatMap(group => group.fields).filter(field => !field.derived);
  const eventFields = availableFields.filter(field => field.eventLevel);
  const minimumRelatedObjects = methodDefinition?.minimumRelatedObjects ?? 0;
  const fields = minimumRelatedObjects ? [] : eventFields.length ? eventFields : availableFields;
  const needsProtection = methodDefinition?.input === 'protection';
  const needsObjects = methodDefinition?.input === 'objects' || methodDefinition?.input === 'strategy';
  const candidates = graph.objects.filter(item => {
    if (item.id === object.id || item.type === 'trade') return false;
    if (methodDefinition?.input === 'strategy') return item.type === 'strategy';
    if (method === 'removeEvidence') return graph.relationships.some(edge => edge.type === 'supports' && edge.sourceId === item.id && edge.targetId === object.id);
    return true;
  });
  const sharedCard=['trade','strategy'].includes(object.type);
  const submit=async()=>{
    const populatedDimensions = Object.fromEntries(Object.entries(dimensions).filter(([key, value]) => value !== '' && fields.some(field => field.id === key)));
    if(await operate({action:'method',objectId:object.id,method,eventTime,availableAt:availableAt||undefined,evidence,dimensions:populatedDimensions,measurements:Object.fromEntries(Object.entries(measurements).filter(([,value])=>value!=='')),relatedObjectIds:related,relationshipId:relationshipId||undefined}))(onRecorded ?? onClose)();
  };
  const heading=<header className="pm-editor-heading"><div><strong>{inline ? methodDefinition?.label : object.name}</strong>{!inline&&<small>Record an observed development</small>}</div><button type="button" className="pm-icon" aria-label="Close event panel" onClick={onClose}>×</button></header>;
  const action=<button type="button" className="pm-button pm-blue" disabled={busy||saving||!eventTime||needsProtection&&!relationshipId||needsObjects&&related.length<Math.max(1, minimumRelatedObjects)||object.status==='Archived'} onClick={()=>void submit()}>{busy?'Recording…':'Record event'}</button>;
  const content=<>
    <div className="pm-interaction-panel-fields">{!inline&&<label>Observed event<select value={method} onChange={event=>{setMethod(event.target.value);setDimensions({});setRelationshipId('');setRelated([]);}}>{definition.methods.map(item=><option value={item.id} key={item.id}>{item.label}{item.state?` → ${item.state}`:''}</option>)}</select></label>}
      <label>Event time<div className="pm-chart-time-controls"><input type="datetime-local" value={eventTime} onChange={event=>setEventTime(event.target.value)}/><button type="button" className="pm-button" onClick={()=>setEventTime(localNow())}>Now</button></div></label>
      {needsProtection&&<label>Protection relationship<select value={relationshipId} onChange={event=>setRelationshipId(event.target.value)}><option value="">Choose protection</option>{graph.relationships.filter(edge=>edge.type==='protects'&&[edge.sourceId,edge.targetId].includes(object.id)).map(edge=><option key={edge.id} value={edge.id}>{graph.objects.find(item=>item.id===edge.sourceId)?.name} → {graph.objects.find(item=>item.id===edge.targetId)?.name}</option>)}</select></label>}
      {needsObjects&&<fieldset><legend>{methodDefinition?.input === 'strategy' ? 'Strategy' : minimumRelatedObjects ? 'Evidence to compare (select at least two)' : 'Related objects'}</legend>{candidates.map(item=><label key={item.id}>
        <input type={methodDefinition?.input === 'strategy' ? 'radio' : 'checkbox'} name="method-related-object" checked={related.includes(item.id)}
          onChange={event=>setRelated(methodDefinition?.input === 'strategy' ? [item.id] : event.target.checked ? [...related,item.id] : related.filter(id=>id!==item.id))}/>
        {item.name}
      </label>)}{!candidates.length&&<p className="pm-view-muted">No eligible objects.</p>}</fieldset>}
      <label>Evidence (optional)<textarea rows={2} value={evidence} onChange={event=>setEvidence(event.target.value)} placeholder="What did you observe?"/></label>
      {!sharedCard&&fields.length>0&&<div className="pm-continuous-dimensions">{fields.map(field=><fieldset key={field.id} className="pm-property pm-continuous-dimension"><legend>{field.label}</legend>{field.description&&<p className="pm-dimension-description">{field.description}</p>}<PropertyInput field={field} value={dimensions[field.id]} onChange={value=>setDimensions({...dimensions,[field.id]:value})}/></fieldset>)}</div>}
      <details className="pm-method-evidence"><summary>Additional evidence / availability</summary><label>Observable at<input type="datetime-local" value={availableAt} onChange={event=>setAvailableAt(event.target.value)}/><small>Defaults to recording time. For historical labels, specify when this became observable.</small></label>
        {['structure','leg'].includes(object.type)&&<div className="pm-fields"><label>Current extent price<input type="number" min="0" step="any" value={measurements.extentPrice??''} onChange={event=>setMeasurements({...measurements,extentPrice:event.target.value===''?'':Number(event.target.value),extentTime:eventTime})}/></label></div>}
        {sharedCard&&<><label>Event dimension<select value={fieldId} onChange={event=>setFieldId(event.target.value)}><option value="">Choose optional dimension</option>{fields.map(field=><option key={field.id} value={field.id}>{field.label}</option>)}</select></label>{fields.find(field=>field.id===fieldId)&&<PropertyInput field={fields.find(field=>field.id===fieldId)!} value={dimensions[fieldId]} onChange={value=>setDimensions({...dimensions,[fieldId]:value})}/>}</>}
        {!needsObjects&&<fieldset><legend>Related evidence</legend>{graph.objects.filter(item=>item.id!==object.id).map(item=><label key={item.id}><input type="checkbox" checked={related.includes(item.id)} onChange={event=>setRelated(event.target.checked?[...related,item.id]:related.filter(id=>id!==item.id))}/>{item.name} · {item.id}</label>)}</fieldset>}
      </details>
    </div></>;
  if(inline)return <section aria-label="Event details">{heading}{content}<div className="pm-interaction-panel-fields">{action}</div></section>;
  if(sharedCard)return <>{heading}{content}<div className="pm-interaction-panel-fields">{action}<small>Saved to Maya only when you Save Market.</small></div></>;
  return <ObjectWorkbenchLayout sidebar={<ObjectInformation object={object} definition={definition}/>} heading={heading} label={`${object.name} event`} footer={<><small className="pm-view-muted">Saved to Maya only when you Save Market.</small><footer className="pm-editor-actions">{action}</footer></>}>{content}</ObjectWorkbenchLayout>;
}
