import { useEffect, useState, type KeyboardEvent } from 'react';
import { useMarketMap } from './MarketMapContext';
import type { MarketObject } from './types';
import ToolEditorLayout from './ToolEditorLayout';

type Props = {
  onClose: () => void;
  onRequestOpen: () => void;
  onApplied: (id: string | null) => void;
};
type Draft = { notes: string; variantId: string };

/** The strategy library is a toolbox: browsing never changes the market map. */
export default function StrategyObjectEditor({onClose,onRequestOpen,onApplied}: Props) {
  const {graph,ontology,strategies,operate,busy,saving,select}=useMarketMap();
  const [strategyId,setStrategyId]=useState('');
  const [drafts,setDrafts]=useState<Record<string,Draft>>({});
  const [editing,setEditing]=useState<MarketObject|null>(null);
  const [timeframe,setTimeframe]=useState(()=>localStorage.getItem('pinaka:workbench-timeframe')||'HOURLY');
  const card=strategies.find(strategy=>strategy.id===strategyId)||(!strategyId?strategies[0]:undefined);
  const selectedId=card?.id||strategyId;
  const draft=drafts[selectedId]||{notes:'',variantId:''};
  const locked=!!editing&&graph.relationships.some(relation=>relation.type==='uses_strategy'&&relation.targetId===editing.id);
  const patch=(values:Partial<Draft>)=>setDrafts(previous=>({...previous,[selectedId]:{...draft,...values}}));
  const choose=(id:string)=>{setStrategyId(id);setEditing(null);};
  const changeTimeframe=(value:string)=>{setTimeframe(value);localStorage.setItem('pinaka:workbench-timeframe',value);};
  useEffect(()=>{
    const handler=(event:Event)=>{
      const object=graph.objects.find(item=>item.id===(event as CustomEvent).detail?.id&&item.type==='strategy');
      if(!object)return;
      const id=String(object.properties.strategyId||'');
      setStrategyId(id);setEditing(structuredClone(object));setTimeframe(object.timeframe);
      setDrafts(previous=>({...previous,[id]:{notes:object.notes||'',variantId:String(object.properties.variantId||'')}}));
      onRequestOpen();
    };
    window.addEventListener('netra:edit-market-strategy',handler);
    return()=>window.removeEventListener('netra:edit-market-strategy',handler);
  },[graph,onRequestOpen]);
  useEffect(()=>{if(editing&&!graph.objects.some(object=>object.id===editing.id))setEditing(null);},[graph,editing]);
  const submit=async()=>{
    if(!card)return;
    const object:MarketObject={...(editing||{id:'',type:'strategy',name:card.name,status:'Watching'}),timeframe,notes:draft.notes,properties:{strategyId:card.id,strategyVersion:editing?.properties.strategyVersion||card.version,variantId:draft.variantId}};
    const result=await operate({action:'upsert',object});
    if(result){
      setDrafts(previous=>({...previous,[card.id]:{notes:'',variantId:''}}));
      setEditing(null);select(result.objectId||null);onApplied(result.objectId||null);
    }
  };
  const keyboard=(event:KeyboardEvent<HTMLDivElement>)=>{
    if(!event.altKey||!['ArrowLeft','ArrowRight'].includes(event.key))return;
    const frames=ontology?.timeframes||[];
    if(!frames.length)return;
    event.preventDefault();const index=frames.indexOf(timeframe);
    changeTimeframe(frames[(index+(event.key==='ArrowRight'?1:-1)+frames.length)%frames.length]);
  };
  const navigation=<>
        {strategies.map((strategy,index)=><button type="button" key={strategy.id} aria-pressed={selectedId===strategy.id} aria-controls="pm-strategy-detail" onClick={()=>choose(strategy.id)} onKeyDown={event=>{
          if(!['ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
          event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?strategies.length-1:(index+(event.key==='ArrowDown'?1:-1)+strategies.length)%strategies.length;
          choose(strategies[next].id);(event.currentTarget.parentElement?.children[next] as HTMLButtonElement)?.focus();
        }}><span>{strategy.name}</span><i aria-hidden="true">›</i></button>)}
    </>;
  const heading=<header className="pm-editor-heading"><div><strong>{card?.name||'Strategy'}</strong><small>{card?`${card.id} · ${card.category||'Strategy library'}`:'Choose a strategy from the list.'}</small></div><div className="pm-editor-heading-controls"><div className="pm-timeframes" aria-label="Strategy timeframe">{ontology?.timeframes.map(frame=><button key={frame} type="button" aria-pressed={timeframe===frame} onClick={()=>changeTimeframe(frame)}>{frame}</button>)}</div><button type="button" className="pm-icon" aria-label="Collapse strategy editor" onClick={onClose}>×</button></div></header>;
  return <div className="pm-strategy-object-editor" onKeyDown={keyboard}><ToolEditorLayout navigation={navigation} navigationLabel="Strategies" heading={heading}
    contentId="pm-strategy-detail" contentLabel={card?`${card.name} details`:'Strategy details'} footer={<>
      <label className="pm-note pm-dimension-note">Object notes / evidence<textarea rows={2} value={draft.notes} placeholder="Add notes about this strategy…" disabled={!card} onChange={event=>patch({notes:event.target.value})}/></label>
      <footer className="pm-editor-actions"><button type="button" className="pm-button pm-blue" disabled={!card||busy||saving} onClick={()=>void submit()}>{busy?'Applying…':editing?'Update Object':'Add to Canvas'}</button></footer>
    </>}>
        <div className="pm-strategy-detail">
          {card?<>
            {!!card.timeframes?.length&&<div className="pm-strategy-meta"><span>{card.timeframes.join(' · ')}</span><span>{card.directions?.join(' / ')}</span></div>}
            {card.summary&&<p>{card.summary}</p>}
            {!!card.variants.length&&<fieldset className="pm-property"><legend>Variant</legend><div className="pm-choices" role="group" aria-label="Strategy variant"><button type="button" disabled={locked} aria-pressed={!draft.variantId} onClick={()=>patch({variantId:''})}>All variants</button>{card.variants.map(variant=><button type="button" key={variant.id} disabled={locked} aria-pressed={draft.variantId===variant.id} onClick={()=>patch({variantId:variant.id})}>{variant.name}</button>)}</div>{card.variants.find(variant=>variant.id===draft.variantId)?.summary&&<p>{card.variants.find(variant=>variant.id===draft.variantId)?.summary}</p>}</fieldset>}
            {locked&&<p className="pm-setup-hint">Variant retained for linked setups.</p>}
            {!!card.operator_checks?.length&&<ol className="pm-strategy-checks">{card.operator_checks.map((check,index)=><li key={index}>{check}</li>)}</ol>}
            {!!card.warnings?.length&&<div className="pm-strategy-warnings">{card.warnings.map((warning,index)=><p key={index}>{warning}</p>)}</div>}
          </>:<p>No strategies available.</p>}
        </div>
  </ToolEditorLayout></div>;
}
