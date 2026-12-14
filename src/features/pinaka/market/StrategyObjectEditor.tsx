import StrategyPlaybook from './StrategyPlaybook';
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
  const [search,setSearch]=useState('');
  const [variantId,setVariantId]=useState(String(object?.properties.variantId||''));
  const [notes,setNotes]=useState(object?.notes||'');
  const [projected,setProjected]=useState(!!object?.hypothetical);
  const [timeframe,setTimeframe]=useState(object?.timeframe||localStorage.getItem('pinaka:workbench-timeframe')||'HOURLY');
  const card=strategies.find(strategy=>strategy.id===strategyId);
  const linked=!!object&&graph.relationships.some(relation=>relation.type==='uses_strategy'&&relation.targetId===object.id);
  const version = card && object?.properties.strategyId !== card.id
    ? card.version
    : String(object?.properties.strategyVersion || card?.version || '');
  const playbook = card?.version === version ? card : undefined;
  const searchWords = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const visibleStrategies = strategies.filter(strategy => {
    const text = [strategy.id, strategy.name, strategy.category].join(' ').toLowerCase();
    return searchWords.every(word => text.includes(word));
  });
  const choose=(id:string)=>{if(linked||id===strategyId)return;setStrategyId(id);setVariantId('');setNotes('');};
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
  const navigation=<>{visibleStrategies.map((strategy,index)=><button type="button" key={strategy.id} disabled={linked&&strategy.id!==strategyId} aria-pressed={strategyId===strategy.id} aria-controls={detailId} onClick={()=>choose(strategy.id)} onKeyDown={event=>{
    if(linked||!['ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
    event.preventDefault();const count=visibleStrategies.length;
    const next=event.key==='Home'?0:event.key==='End'?count-1:(index+(event.key==='ArrowDown'?1:-1)+count)%count;
    choose(visibleStrategies[next].id);(event.currentTarget.parentElement?.children[next] as HTMLButtonElement)?.focus();
  }}><span>{strategy.id}</span><strong>{strategy.name}</strong></button>)}</>;
  const timeframePicker=<div className="pm-timeframes pm-information-timeframes" aria-label="Strategy timeframe">{ontology?.timeframes.map(frame=><button key={frame} type="button" aria-pressed={timeframe===frame} onClick={()=>changeTimeframe(frame)}>{({WEEKLY:'1W',DAILY:'1D',HOURLY:'1H'} as Record<string,string>)[frame]||frame}</button>)}</div>;
  const sidebar=<>
    {timeframePicker}
    {!linked && <input className="pm-strategy-search" type="search" placeholder="Find a strategy…" aria-label="Find a strategy" value={search} onChange={event=>setSearch(event.target.value)}/>}
    <nav className="pm-strategy-library" aria-label="Strategies">
      {navigation}
      {!visibleStrategies.length && <p>{strategies.length ? 'No matching strategies.' : 'No strategies available.'}</p>}
    </nav>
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
    {strategyId ? <>
      <StrategyPlaybook strategy={playbook} name={card?.name || object?.name || strategyId} id={strategyId}
        version={version} variantId={variantId} locked={linked} showName={!inline || (!!card && card.name !== object?.name)}
        onVariantChange={setVariantId}/>
      <label className="pm-note pm-object-flow-note pm-playbook-block">Strategy notes<textarea rows={2} value={notes}
        disabled={!card} onChange={event=>setNotes(event.target.value)}/></label>
    </> : <p className="pm-editor-empty">{strategies.length?'Choose a strategy from the library.':'No strategies available.'}</p>}
    </div>
  </ObjectWorkbenchLayout></div>;
}
