import { useState, type KeyboardEvent } from 'react';
import { useMarketMap } from './MarketMapContext';
import ObjectWorkbenchLayout from './ObjectWorkbenchLayout';
import PropertyInput from './PropertyInput';
import type { Condition, MarketObject, PropertyField, PropertyValue } from './types';

export default function SetupObjectEditor({object,onClose,onOpenStrategy,onApplied}: {
  object?:MarketObject;onClose:()=>void;onOpenStrategy:()=>void;onApplied:(id:string|null)=>void;
}) {
  const {graph,ontology,operate,busy,saving,select}=useMarketMap();
  const definition=ontology?.objectTypes.find(type=>type.id==='setup');
  const initial=():MarketObject=>object?structuredClone(object):{id:'',type:'setup',name:'',timeframe:localStorage.getItem('pinaka:workbench-timeframe')||'HOURLY',status:definition?.defaultState||'Watching',notes:'',properties:{...definition?.defaultProperties}};
  const initialStrategy=()=>object?graph.relationships.find(relation=>relation.type==='uses_strategy'&&relation.sourceId===object.id)?.targetId||'':'';
  const initialReferences=()=>object?graph.relationships.filter(relation=>relation.type==='supports'&&relation.targetId===object.id).map(relation=>relation.sourceId):[];
  const [draft,setDraft]=useState<MarketObject>(initial);
  const [strategyObjectId,setStrategyObjectId]=useState(initialStrategy);
  const [references,setReferences]=useState<string[]>(initialReferences);
  const fields=definition?.groups.flatMap(group=>group.fields)||[];
  const strategyObjects=graph.objects.filter(item=>item.type==='strategy');
  const evidenceObjects=graph.objects.filter(item=>!['setup','strategy','trade'].includes(item.type));
  const patch=(key:string,value:PropertyValue)=>setDraft(previous=>({...previous,properties:{...previous.properties,[key]:value}}));
  const reset=()=>{setDraft(initial());setStrategyObjectId(initialStrategy());setReferences(initialReferences());};
  const changeTimeframe=(value:string)=>{localStorage.setItem('pinaka:workbench-timeframe',value);setDraft(previous=>({...previous,timeframe:value}));};
  const submit=async()=>{
    if(busy||saving)return;
    const result=await operate({action:'upsert',object:draft,referenceIds:references,strategyObjectId});
    if(result){select(result.objectId||null);onApplied(result.objectId||null);}
  };
  const renderField=(field:PropertyField)=>{
    const value=draft.properties[field.id];
    const simple=field.kind==='condition'&&(value==null||typeof value==='string'||typeof value==='object'&&!Array.isArray(value)&&value.op==='manual');
    return <fieldset key={field.id} className="pm-property"><legend>{field.id==='entry'?'Next condition / trigger':field.label}</legend>
      {simple?<textarea aria-label={field.label} rows={2} value={typeof value==='string'?value:typeof value==='object'&&!Array.isArray(value)?String((value as Condition).text||''):''} placeholder={field.id==='entry'?'What are you waiting for?':field.id==='hypothesis'?'What opportunity do you see?':field.id==='invalidation'?'What would make this setup invalid?':field.description||field.label} onChange={event=>patch(field.id,event.target.value?{op:'manual',text:event.target.value}:'')}/>:<PropertyInput field={field} value={value} onChange={value=>patch(field.id,value)}/>}
    </fieldset>;
  };
  const primary=['hypothesis','entry','invalidation','objective'];
  const extra=fields.filter(field=>!['strategyId','strategyVersion','variantId','direction','qualification',...primary].includes(field.id));
  const heading=<header className="pm-editor-heading"><div><strong>{draft.id?'Edit opportunity':'New opportunity'}</strong><small>Connect the evidence. Describe the trade you are watching.</small></div><div className="pm-editor-heading-controls"><button type="button" className="pm-button pm-red" disabled={busy||saving} title={object?'Restore original values':'Clear setup draft'} onClick={reset}>Reset</button><button type="button" className="pm-icon" aria-label="Close setup editor" onClick={onClose}>×</button></div></header>;
  const keyboard=(event:KeyboardEvent<HTMLDivElement>)=>{
    if(!event.altKey||!['ArrowLeft','ArrowRight'].includes(event.key))return;
    const frames=ontology?.timeframes||[];if(!frames.length)return;
    event.preventDefault();changeTimeframe(frames[(frames.indexOf(draft.timeframe)+(event.key==='ArrowRight'?1:-1)+frames.length)%frames.length]);
  };
  const sidebar=<div className="pm-opportunity-information">
    <label>Name<input value={draft.name} placeholder="Setup name (optional)" onChange={event=>setDraft({...draft,name:event.target.value})}/></label>
    <div className="pm-timeframes pm-information-timeframes" aria-label="Setup timeframe">{ontology?.timeframes.map(frame=><button key={frame} type="button" aria-pressed={draft.timeframe===frame} onClick={()=>changeTimeframe(frame)}>{({WEEKLY:'1W',DAILY:'1D',HOURLY:'1H'} as Record<string,string>)[frame]||frame}</button>)}</div>
    {fields.find(field=>field.id==='direction')&&renderField(fields.find(field=>field.id==='direction')!)}
    <label>Status<select value={draft.status} onChange={event=>{const properties={...draft.properties};if(fields.find(field=>field.id==='qualification')?.options?.includes(event.target.value))properties.qualification=event.target.value;else delete properties.qualification;setDraft({...draft,status:event.target.value,properties});}}>{definition?.lifecycleStates.map(state=><option key={state}>{state}</option>)}</select></label>
    <label>Strategy<select value={strategyObjectId} onChange={event=>setStrategyObjectId(event.target.value)}><option value="">{draft.id&&draft.properties.strategyId?`Earlier reference · ${draft.properties.strategyId}`:'Choose later (optional)'}</option>{strategyObjects.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
    {!strategyObjects.length&&<button type="button" className="pm-button" onClick={onOpenStrategy}>Choose strategy</button>}
    <small className="pm-setup-hint">Supporting objects provide context without re-entering their details.</small>
  </div>;
  return <div className="pm-setup-object-editor pm-opportunity-editor" onKeyDown={keyboard}><ObjectWorkbenchLayout sidebar={sidebar} heading={heading} label="Setup opportunity">
    <div className="pm-opportunity-fields">{primary.flatMap(id=>fields.filter(field=>field.id===id)).map(renderField)}</div>
    <details className="pm-playbook-section"><summary>Supporting market objects · {references.length}</summary><div className="pm-opportunity-references">{!evidenceObjects.length&&<p className="pm-view-muted">Add evidence on the canvas when available.</p>}{evidenceObjects.map(item=><label key={item.id}><input type="checkbox" checked={references.includes(item.id)} onChange={event=>setReferences(event.target.checked?[...references,item.id]:references.filter(id=>id!==item.id))}/><span>{item.name}<small>{item.type} · {item.timeframe}</small></span></label>)}</div></details>
    <details className="pm-playbook-section"><summary>More details</summary>{extra.map(renderField)}<label className="pm-opportunity-time">Chart time<input type="datetime-local" value={draft.chartTime?.slice(0,16)||''} onChange={event=>setDraft({...draft,chartTime:event.target.value})}/></label><label className="pm-review-check"><input type="checkbox" checked={!!draft.hypothetical} onChange={event=>setDraft({...draft,hypothetical:event.target.checked})}/>Hypothetical / possible setup</label></details>
    <label className="pm-note pm-object-flow-note">Setup notes<textarea rows={2} value={draft.notes} placeholder="Additional context for this opportunity…" onChange={event=>setDraft({...draft,notes:event.target.value})}/></label>
    <footer className="pm-editor-actions"><button type="button" className="pm-button pm-blue" disabled={busy||saving} onClick={()=>void submit()}>{busy?'Applying…':draft.id?'Update setup':'Add to Canvas'}</button></footer>
  </ObjectWorkbenchLayout></div>;
}
