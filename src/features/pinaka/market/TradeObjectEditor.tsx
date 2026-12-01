import { useEffect, useRef, useState } from 'react';
import { useNetra } from '@/context/NetraContext';
import UnifiedTradeCard from '@/features/trades/UnifiedTradeCard';
import { useTradeCards } from '@/features/trades/useTradeCards';
import { tradeCardLabel } from '@/features/trades/helpers';
import type { TradeCard } from '@/features/trades/types';
import { useMarketMap } from './MarketMapContext';

/** A canvas node references the shared position card. It never owns a second ledger. */
export default function TradeObjectEditor({open,objectId,onClose,onApplied}: {
  open:boolean;objectId:string|null;onClose:()=>void;onApplied:(id:string,close:boolean)=>void;
}) {
  const {session,activeSessionId,showToast}=useNetra();
  const {graph,saved,operate,busy,saving}=useMarketMap();
  const {cards,updateCard,addCard,saveDraft,getCard,assetPrefix,getAuthHeaders}=useTradeCards({initialCard:false,
    retainedIds:graph.objects.filter(object=>object.type==='trade').map(object=>String(object.properties.clientPositionId))});
  const [cardId,setCardId]=useState<string|null>(null);
  const [applying,setApplying]=useState(false);
  const draftId=useRef<string|null>(null);
  const openRef=useRef({graph,cards,addCard});openRef.current={graph,cards,addCard};
  useEffect(()=>{
    if(!open)return;
    const state=openRef.current;
    const object=state.graph.objects.find(item=>item.id===objectId&&item.type==='trade');
    if(object){
      const id=String(object.properties.clientPositionId);
      setCardId(id);
      return;
    }
    const placed=new Set(state.graph.objects.filter(item=>item.type==='trade').map(item=>String(item.properties.clientPositionId)));
    let draft=state.cards.find(card=>card.id===draftId.current&&!card.closed&&!placed.has(card.id))
      ||state.cards.find(card=>!card.closed&&!placed.has(card.id));
    if(!draft)draft=state.addCard();
    draftId.current=draft.id;setCardId(draft.id);
  },[open,objectId]);
  const card=cards.find(item=>item.id===cardId);
  const node=graph.objects.find(object=>object.type==='trade'&&object.properties.clientPositionId===cardId);
  const setupId=node?graph.relationships.find(relation=>relation.type==='forms_trade'&&relation.targetId===node.id)?.sourceId:card?.setupId;
  const setups=graph.objects.filter(object=>object.type==='setup');
  const setup=setups.find(object=>object.id===setupId);
  const attach=async(current:TradeCard)=>{
    const linkedSetup=setups.find(object=>object.id===current.setupId);
    return operate({action:'attach_trade',clientPositionId:current.id,name:tradeCardLabel(current),setupId:current.setupId||null,
      timeframe:linkedSetup?.timeframe||node?.timeframe||localStorage.getItem('pinaka:workbench-timeframe')||'HOURLY',
      status:current.closed?'Completed':current.positionId?'Active':'Watching'});
  };
  const updatesWithSetup=(updates:Partial<TradeCard>={})=>({setupId:setupId||undefined,...updates});
  const addToCanvas=async()=>{
    if(!card||applying)return;
    setApplying(true);
    try{
      const next={...card,...updatesWithSetup()};updateCard(card.id,updatesWithSetup());
      const result=await attach(next);
      if(result?.objectId){draftId.current=null;onApplied(result.objectId,true);}
    }finally{setApplying(false);}
  };
  const save=async(updates:Partial<TradeCard>={})=>{
    if(!card||applying)return false;
    const next={...card,...updatesWithSetup(updates)};
    if(!card.positionId){
      const savedNode=saved.objects.find(object=>object.type==='trade'&&object.properties.clientPositionId===card.id);
      const savedLink=saved.relationships.find(link=>link.type==='forms_trade'&&link.targetId===savedNode?.id);
      if(!next.setupId||savedLink?.sourceId!==next.setupId){
        showToast('Add this position to the canvas, connect one setup, then Save Market before saving the position.','error');return false;
      }
    }
    // Linking to a draft setup never silently confirms the user's analysis.
    if(next.setupId&&!saved.objects.some(object=>object.type==='setup'&&object.id===next.setupId)){
      showToast('Save Market before saving a trade based on this new setup.','error');return false;
    }
    setApplying(true);
    try{
      const result=await attach(next);if(!result?.objectId)return false;
      const success=await saveDraft(card.id,updatesWithSetup(updates));
      if(success){
        const stored=getCard(card.id);if(stored)await attach(stored);
        draftId.current=null;onApplied(result.objectId,false);
      }
      return success;
    }finally{setApplying(false);}
  };
  if(!open)return null;
  return <div className="pm-trade-object-editor">
    <header className="pm-editor-heading pm-position-heading"><div><strong>{card?tradeCardLabel(card):'Position'}</strong><small>{setup?`Position · ${setup.name}`:'Position'}</small></div>
      <div className="pm-editor-heading-controls"><span className="pm-position-status">{card?.closed?'Closed':card?.entryLocked?'Open position':'Draft position'}</span><button type="button" className="pm-button pm-blue" disabled={!card||applying||busy||saving} onClick={()=>void addToCanvas()}>{applying?'Applying…':node?'Update canvas':'Add to canvas'}</button><button type="button" className="pm-icon" aria-label="Close position editor" onClick={onClose}>×</button></div>
    </header>
    <div className="pm-trade-object-detail">
      {card?<>
        <div className="terminal-trade-dock is-inline pm-trade-card-host"><UnifiedTradeCard executionOnly key={card.id} card={card} tradeIndex={cards.findIndex(item=>item.id===card.id)} assetPrefix={assetPrefix}
          username={session?.userName||''} terminalSessionId={activeSessionId?String(activeSessionId):null}
          onChange={updates=>updateCard(card.id,updates)} onSaveDraft={save} onRemove={()=>{}} canRemove={false}
          isLocked={applying||busy||saving} getAuthHeaders={getAuthHeaders}/></div>
      </>:<p className="pm-trade-unavailable">This position card is unavailable. Close the editor and open a position from the canvas.</p>}
    </div>
  </div>;
}
