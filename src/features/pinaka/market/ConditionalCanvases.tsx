import {useState} from 'react';
import {useMarketMap} from './MarketMapContext';
import ConditionEditor from './ConditionEditor';
import ToolEditorLayout from './ToolEditorLayout';
import type {Condition,ConditionalCanvas} from './types';

/** A possible route is evaluated separately from the observed market map. */
export default function ConditionalCanvases({onClose}:{onClose:()=>void}){
  const {graph,operate,busy,saving}=useMarketMap();
  const [selected,setSelected]=useState('');
  const [name,setName]=useState('');
  const [condition,setCondition]=useState<Condition>({op:'manual',text:''});
  const [objectIds,setObjectIds]=useState<string[]>([]);
  const [result,setResult]=useState<{status:string;asOf:string}|null>(null);
  const [asOf,setAsOf]=useState('');
  const choose=(branch?:ConditionalCanvas)=>{setSelected(branch?.id||'');setName(branch?.name||'');setCondition(branch?.condition||{op:'manual',text:''});setObjectIds(branch?.objectIds||[]);setResult(null);};
  const navigation=<><button type="button" aria-pressed={!selected} onClick={()=>choose()}>+ New conditional canvas</button>{graph.scenarios?.map(branch=><button key={branch.id} type="button" aria-pressed={branch.id===selected} onClick={()=>choose(branch)}>{branch.name}</button>)}</>;
  return <ToolEditorLayout navigation={navigation} navigationLabel="Conditional canvases" contentId="pm-conditional-canvas" contentLabel="Conditional canvas" heading={<header className="pm-editor-heading"><div><strong>Conditional canvases</strong><small>Define possible developments. Unknown evidence keeps a branch monitoring.</small></div><button className="pm-icon" type="button" aria-label="Close conditional canvases" onClick={onClose}>×</button></header>}
    footer={<footer className="pm-editor-actions">{selected&&<button className="pm-button pm-red" type="button" disabled={busy||saving} onClick={async()=>{if(await operate({action:'delete_scenario',scenarioId:selected}))choose();}}>Delete</button>}<button className="pm-button pm-blue" type="button" disabled={busy||saving||!name.trim()} onClick={async()=>{const applied=await operate({action:'upsert_scenario',scenario:{id:selected||undefined,name,condition,objectIds}});if(applied){setSelected(applied.objectId||'');setResult(null);}}}>Apply to draft</button></footer>}>
    <label className="pm-property">Branch name<input value={name} onChange={event=>setName(event.target.value)} placeholder="If sweep and reclaim…"/></label>
    <ConditionEditor value={condition} onChange={setCondition}/>
    <fieldset className="pm-setup-references"><legend>Hypothetical objects in this branch</legend>{graph.objects.filter(obj=>obj.hypothetical).map(obj=><label key={obj.id}><input type="checkbox" checked={objectIds.includes(obj.id)} onChange={event=>setObjectIds(event.target.checked?[...objectIds,obj.id]:objectIds.filter(id=>id!==obj.id))}/>{obj.name} · {obj.id}</label>)}{!graph.objects.some(obj=>obj.hypothetical)&&<p className="pm-view-muted">Mark future objects as hypothetical in Object information, then include them here.</p>}</fieldset>
    {selected&&<section className="pm-view-section"><label>Evaluate as of (optional)<input type="datetime-local" value={asOf} onChange={event=>setAsOf(event.target.value)}/></label><button type="button" className="pm-button" disabled={busy||saving} onClick={async()=>{const response=await operate({action:'evaluate_scenario',scenarioId:selected,asOf:asOf||undefined});if(response)setResult(response.evaluation as unknown as {status:string;asOf:string});}}>Evaluate saved draft conditions</button>{result&&<p role="status">{result.status} · {result.asOf}<small className="pm-view-muted"> Observed objects have not changed.</small></p>}</section>}
  </ToolEditorLayout>;
}
