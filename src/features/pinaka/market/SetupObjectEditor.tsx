import { useEffect, useState, type KeyboardEvent } from 'react';
import { useMarketMap } from './MarketMapContext';
import ObjectWorkbenchLayout,{ObjectEventHistory} from './ObjectWorkbenchLayout';
import PropertyInput from './PropertyInput';
import type { MarketObject,PropertyValue } from './types';

export default function SetupObjectEditor({onClose,onRequestOpen,onOpenStrategy,onApplied}: {
  onClose:()=>void;onRequestOpen:()=>void;onOpenStrategy:()=>void;onApplied:(id:string|null)=>void;
}) {
  const {graph,ontology,operate,busy,saving,select}=useMarketMap();
  const newDraft=():MarketObject=>({id:'',type:'setup',name:'',timeframe:localStorage.getItem('pinaka:workbench-timeframe')||'HOURLY',status:'Watching',notes:'',properties:{qualification:'Watching'}});
  const [draft,setDraft]=useState<MarketObject>(newDraft);
  const [strategyObjectId,setStrategyObjectId]=useState('');
  const [references,setReferences]=useState<string[]>([]);
  const definition=ontology?.objectTypes.find(type=>type.id==='setup');
  const fields=definition?.groups.flatMap(group=>group.fields).filter(field=>!['strategyVersion','variantId'].includes(field.id))||[];
  const strategyObjects=graph.objects.filter(object=>object.type==='strategy');
  const evidenceObjects=graph.objects.filter(object=>!['setup','strategy','trade'].includes(object.type));
  const patch=(key:string,value:PropertyValue)=>setDraft(previous=>({...previous,properties:{...previous.properties,[key]:value}}));
  const changeTimeframe=(value:string)=>{localStorage.setItem('pinaka:workbench-timeframe',value);setDraft(previous=>({...previous,timeframe:value}));};
  useEffect(()=>{
    const handler=(event:Event)=>{
      const object=graph.objects.find(item=>item.id===(event as CustomEvent).detail?.id&&item.type==='setup');
      if(!object)return;
      setDraft(structuredClone(object));
      setStrategyObjectId(graph.relationships.find(relation=>relation.type==='uses_strategy'&&relation.sourceId===object.id)?.targetId||'');
      setReferences(graph.relationships.filter(relation=>relation.type==='supports'&&relation.targetId===object.id).map(relation=>relation.sourceId));
      onRequestOpen();
    };
    window.addEventListener('netra:edit-market-setup',handler);
    return()=>window.removeEventListener('netra:edit-market-setup',handler);
  },[graph,onRequestOpen]);
  const submit=async()=>{
    const operation:Record<string,unknown>={action:'upsert',object:draft,referenceIds:references};
    operation.strategyObjectId=strategyObjectId;
    const result=await operate(operation);
    if(result){setDraft(newDraft());setStrategyObjectId('');setReferences([]);select(result.objectId||null);onApplied(result.objectId||null);}
  };
  const heading=<header className="pm-editor-heading"><div><strong>{draft.id?'Edit Setup':'New Setup'}</strong><small>{definition?.description}</small></div><div className="pm-editor-heading-controls"><button type="button" className="pm-icon" aria-label="Collapse setup editor" onClick={onClose}>×</button></div></header>;
  const keyboard=(event:KeyboardEvent<HTMLDivElement>)=>{
    if(!event.altKey||!['ArrowLeft','ArrowRight'].includes(event.key))return;
    const frames=ontology?.timeframes||[];if(!frames.length)return;
    event.preventDefault();changeTimeframe(frames[(frames.indexOf(draft.timeframe)+(event.key==='ArrowRight'?1:-1)+frames.length)%frames.length]);
  };
  const sidebar=<><div className="pm-fields pm-common-fields">
    <label>Name<input value={draft.name} placeholder="Setup name (optional)" onChange={event=>setDraft({...draft,name:event.target.value})}/></label>
    <label>Timeframe<select aria-label="Setup timeframe" value={draft.timeframe} onChange={event=>changeTimeframe(event.target.value)}>{ontology?.timeframes.map(frame=><option key={frame}>{frame}</option>)}</select></label>
    <label>Status<select value={draft.status} onChange={event=>setDraft({...draft,status:event.target.value})}>{definition?.lifecycleStates.map(state=><option key={state}>{state}</option>)}</select></label>
    <label>Chart time<input type="datetime-local" value={draft.chartTime?.slice(0,16)||''} onChange={event=>setDraft({...draft,chartTime:event.target.value})}/></label>
    </div><ObjectEventHistory object={draft} definition={definition}/></>;
  return <div className="pm-setup-object-editor" onKeyDown={keyboard}><ObjectWorkbenchLayout sidebar={sidebar} heading={heading} label="Setup dimensions" footer={<>
    <label className="pm-note pm-dimension-note">Object notes / evidence<textarea rows={2} value={draft.notes} placeholder="Describe this opportunity…" onChange={event=>setDraft({...draft,notes:event.target.value})}/></label>
    <footer className="pm-editor-actions"><button type="button" className="pm-button pm-blue" disabled={busy||saving} onClick={()=>void submit()}>{busy?'Applying…':draft.id?'Update Object':'Add to Canvas'}</button></footer>
  </>}>
    <label className="pm-review-check"><input type="checkbox" checked={!!draft.hypothetical} onChange={event=>setDraft({...draft,hypothetical:event.target.checked})}/>Hypothetical / possible setup</label>
    <div className="pm-continuous-dimensions">{fields.map(field=><section key={field.id} className="pm-continuous-dimension"><fieldset className="pm-property"><legend>{field.id==='strategyId'?'Strategy object':field.label}</legend>
      {field.description&&<p className="pm-dimension-description">{field.description}</p>}
      {field.id==='strategyId'?<><select value={strategyObjectId} onChange={event=>setStrategyObjectId(event.target.value)}><option value="">{draft.id&&draft.properties.strategyId?`Earlier library reference · ${draft.properties.strategyId}`:'No strategy assigned (optional)'}</option>{strategyObjects.map(object=><option key={object.id} value={object.id}>{object.name} · {object.id}</option>)}</select>{!strategyObjects.length&&<button type="button" className="pm-button" onClick={onOpenStrategy}>Choose strategy</button>}</>:<PropertyInput field={field} value={draft.properties[field.id]} onChange={value=>patch(field.id,value)}/>}
    </fieldset></section>)}</div>
    <fieldset className="pm-setup-references"><legend>Supporting market objects</legend>{!evidenceObjects.length&&<p>You can add supporting objects later.</p>}{evidenceObjects.map(object=><label key={object.id}><input type="checkbox" checked={references.includes(object.id)} onChange={event=>setReferences(event.target.checked?[...references,object.id]:references.filter(id=>id!==object.id))}/><span>{object.name}<small>{object.type} · {object.timeframe} · {object.id}</small></span></label>)}</fieldset>
  </ObjectWorkbenchLayout></div>;
}
