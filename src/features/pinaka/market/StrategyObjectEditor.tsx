import { useId, useState, type KeyboardEvent } from 'react';
import { useMarketMap } from './MarketMapContext';
import type { MarketObject } from './types';
import ObjectWorkbenchLayout from './ObjectWorkbenchLayout';
import ProjectedMoveSwitch from './ProjectedMoveSwitch';

type Props = { object?: MarketObject; inline?: boolean; onClose: () => void; onApplied: (id: string | null) => void };

/** Library browsing is a draft; only Add/Update changes the working canvas. */
export default function StrategyObjectEditor({object,inline=false,onClose,onApplied}: Props) {
  const detailId = useId();
  const {graph,ontology,strategies,operate,busy,saving,select}=useMarketMap();
  const [strategyId,setStrategyId]=useState(String(object?.properties.strategyId||''));
  const [variantId,setVariantId]=useState(String(object?.properties.variantId||''));
  const [notes,setNotes]=useState(object?.notes||'');
  const [projected,setProjected]=useState(!!object?.hypothetical);
  const [timeframe,setTimeframe]=useState(object?.timeframe||localStorage.getItem('pinaka:workbench-timeframe')||'HOURLY');
  const card=strategies.find(strategy=>strategy.id===strategyId);
  const linked=!!object&&graph.relationships.some(relation=>relation.type==='uses_strategy'&&relation.targetId===object.id);
  const variant=card?.variants.find(item=>item.id===variantId);
  const choose=(id:string)=>{if(linked)return;setStrategyId(id);setVariantId('');setNotes('');};
  const reset=()=>{setProjected(!!object?.hypothetical);setStrategyId(String(object?.properties.strategyId||''));setVariantId(String(object?.properties.variantId||''));setNotes(object?.notes||'');setTimeframe(object?.timeframe||localStorage.getItem('pinaka:workbench-timeframe')||'HOURLY');};
  const changeTimeframe=(value:string)=>{setTimeframe(value);localStorage.setItem('pinaka:workbench-timeframe',value);};
  const submit=async()=>{
    if(!card||busy||saving)return;
    const next:MarketObject={...(object||{id:'',type:'strategy',name:card.name,status:'Watching'}),name:object?.properties.strategyId===card.id?object.name:card.name,timeframe,notes,hypothetical:projected,
      properties:{...object?.properties,strategyId:card.id,strategyVersion:object?.properties.strategyId===card.id?object.properties.strategyVersion||card.version:card.version,variantId}};
    const result=await operate({action:'upsert',object:next});
    if(result){select(result.objectId||null);onApplied(result.objectId||null);}
  };
  const keyboard=(event:KeyboardEvent<HTMLDivElement>)=>{
    if(!event.altKey||!['ArrowLeft','ArrowRight'].includes(event.key))return;
    const frames=ontology?.timeframes||[];if(!frames.length)return;
    event.preventDefault();changeTimeframe(frames[(frames.indexOf(timeframe)+(event.key==='ArrowRight'?1:-1)+frames.length)%frames.length]);
  };
  const navigation=<>{strategies.map((strategy,index)=><button type="button" className="pm-button" key={strategy.id} disabled={linked&&strategy.id!==strategyId} aria-pressed={strategyId===strategy.id} aria-controls={detailId} onClick={()=>choose(strategy.id)} onKeyDown={event=>{
    if(linked||!['ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
    event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?strategies.length-1:(index+(event.key==='ArrowDown'?1:-1)+strategies.length)%strategies.length;
    choose(strategies[next].id);(event.currentTarget.parentElement?.children[next] as HTMLButtonElement)?.focus();
  }}><span>{strategy.name}</span><i aria-hidden="true">›</i></button>)}</>;
  const timeframePicker=<div className="pm-timeframes pm-information-timeframes" aria-label="Strategy timeframe">{ontology?.timeframes.map(frame=><button key={frame} type="button" aria-pressed={timeframe===frame} onClick={()=>changeTimeframe(frame)}>{({WEEKLY:'1W',DAILY:'1D',HOURLY:'1H'} as Record<string,string>)[frame]||frame}</button>)}</div>;
  const sidebar=<>
    {timeframePicker}
    <nav className="pm-inspector-list pm-strategy-library" aria-label="Strategies">{navigation}</nav>
    <ProjectedMoveSwitch checked={projected} onChange={setProjected}/>
  </>;
  const actions=<div className="pm-object-header-actions">
    <button type="button" className="pm-button" disabled={busy||saving} onClick={reset}>Reset</button>
    <button type="button" className="pm-button pm-blue" disabled={!card||busy||saving} onClick={()=>void submit()}>{busy?'Applying…':object?'Update':'Add to Canvas'}</button>
    <button type="button" className="pm-icon" aria-label="Close strategy editor" onClick={onClose}>×</button>
  </div>;
  return <div className="pm-strategy-object-editor pm-playbook-editor" onKeyDown={keyboard}>
    {!inline&&<header className="pm-inspector-rail">
      <div className="pm-inspector-rail-name"><strong>Strategy</strong></div>
      <div className="pm-inspector-rail-controls">{actions}</div>
    </header>}
    <ObjectWorkbenchLayout sidebar={sidebar} heading={null} label="Strategy playbook" footer={inline ? actions : undefined}>
    <div id={detailId}>
    {card?<div className="pm-strategy-detail">
      <h3 className="pm-strategy-title">{card.name}</h3>
      <div className="pm-strategy-meta"><span>{card.id} · {object?.properties.strategyId===card.id ? object.properties.strategyVersion||card.version : card.version}</span></div>
      <div className="pm-strategy-meta"><span>{card.category}</span><span>{card.timeframes?.join(' · ')}</span><span>{card.directions?.join(' / ')}</span></div>
      {card.summary&&<p className="pm-playbook-premise">{card.summary}</p>}
      {!!card.variants.length&&<fieldset className="pm-property"><legend>Variant</legend><div className="pm-variant-rail" role="group" aria-label="Strategy variant">{card.variants.map(item=><button type="button" key={item.id} disabled={linked} aria-pressed={variantId===item.id} onClick={()=>setVariantId(variantId===item.id?'':item.id)}>{item.name}</button>)}</div>{variant?.summary&&<p className="pm-variant-description">{variant.summary}</p>}</fieldset>}
      {linked&&<p className="pm-setup-hint">Linked setups retain this playbook and variant.</p>}
      {!!card.operator_checks?.length&&<section className="pm-playbook-section"><h4>Conditions to observe</h4><ol className="pm-strategy-checks">{card.operator_checks.map((check,index)=><li key={index}>{check}</li>)}</ol></section>}
      {!!card.warnings?.length&&<details className="pm-playbook-section"><summary>Playbook notes</summary><div className="pm-strategy-warnings">{card.warnings.map((warning,index)=><p key={index}>{warning}</p>)}</div></details>}
      <label className="pm-note pm-object-flow-note">Strategy notes<textarea rows={2} value={notes} placeholder="Notes for this playbook…" onChange={event=>setNotes(event.target.value)}/></label>
    </div>:<p className="pm-editor-empty">{strategies.length?'Choose a strategy from the list.':'No strategies available.'}</p>}
    </div>
  </ObjectWorkbenchLayout></div>;
}
