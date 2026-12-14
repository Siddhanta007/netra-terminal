import PositionPathButton from './PositionPathButton';
import { useEffect, useRef, useState } from 'react';
import { useNetra } from '@/context/NetraContext';
import UnifiedTradeCard from '@/features/trades/UnifiedTradeCard';
import { useTradeCards } from '@/features/trades/useTradeCards';
import { tradeCardLabel } from '@/features/trades/helpers';
import type { TradeCard } from '@/features/trades/types';
import { useMarketMap } from './MarketMapContext';
import type { MarketObject } from './types';
import { describeSetupTrigger, inheritLinkedSetup, refreshSetupPlan, setupPlanFields, setupReference, setupStrategy, snapshotSetupPlan } from './setupPlan';

/** A canvas node references the shared position card. It never owns a second ledger. */
export default function TradeObjectEditor({open,objectId,fromSetupId,onOpenSource,onClose,onApplied}: {
  open:boolean;objectId:string|null;fromSetupId?:string|null;onOpenSource?:(object:MarketObject)=>void;onClose:()=>void;onApplied:(id:string,close:boolean)=>void;
}) {
  const {session,activeSessionId,showToast}=useNetra();
  const {graph,saved,ontology,operate,busy,saving}=useMarketMap();
  const {cards,updateCard,addCard,saveDraft,getCard,assetPrefix,getAuthHeaders}=useTradeCards({initialCard:false,
    retainedIds:graph.objects.filter(object=>object.type==='trade').map(object=>String(object.properties.clientPositionId))});
  const [cardId,setCardId]=useState<string|null>(null);
  const [applying,setApplying]=useState(false);
  const draftId=useRef<string|null>(null);
  const openRef=useRef({graph,cards,addCard,ontology});openRef.current={graph,cards,addCard,ontology};
  useEffect(()=>{
    if(!open)return;
    const state=openRef.current;
    const object=state.graph.objects.find(item=>item.id===objectId&&item.type==='trade');
    if(object){
      const id=String(object.properties.clientPositionId);
      setCardId(id);
      return;
    }
    const setup = fromSetupId && state.graph.objects.find(item=>item.id===fromSetupId&&item.type==='setup');
    if (setup) {
      const link = state.graph.relationships.find(edge=>edge.type==='forms_trade'&&edge.sourceId===setup.id);
      const position = state.graph.objects.find(item=>item.id===link?.targetId);
      const existing = state.cards.find(item=>item.id===position?.properties.clientPositionId)
        ?? state.cards.find(item=>item.setupId===setup.id&&!item.closed);
      const snapshot=snapshotSetupPlan(setup,state.graph,state.ontology);
      const planned = existing ?? state.addCard({...snapshot.values,setupId:setup.id,setupPlanSnapshot:snapshot,strategy:setupStrategy(setup)});
      draftId.current=planned.id;
      setCardId(planned.id);
      return;
    }
    const placed=new Set(state.graph.objects.filter(item=>item.type==='trade').map(item=>String(item.properties.clientPositionId)));
    let draft=state.cards.find(card=>card.id===draftId.current&&!card.closed&&!card.setupId&&!placed.has(card.id))
      ||state.cards.find(card=>!card.closed&&!card.setupId&&!placed.has(card.id));
    if(!draft)draft=state.addCard();
    draftId.current=draft.id;setCardId(draft.id);
  },[open,objectId,fromSetupId]);
  const card=cards.find(item=>item.id===cardId);
  const node=graph.objects.find(object=>object.type==='trade'&&object.properties.clientPositionId===cardId);
  const setupId=node?graph.relationships.find(relation=>relation.type==='forms_trade'&&relation.targetId===node.id)?.sourceId:card?.setupId;
  const setups=graph.objects.filter(object=>object.type==='setup');
  const setup=setups.find(object=>object.id===setupId);
  const trigger=setup&&setupReference(graph,setup.id,'entry_reference');
  const invalidation=setup&&setupReference(graph,setup.id,'invalidation_reference');
  const rules=setup&&describeSetupTrigger(setup,trigger,graph,ontology);
  const snapshot=card?.setupPlanSnapshot;
  const latestPlan=setup&&snapshotSetupPlan(setup,graph,ontology);
  useEffect(()=>{
    if(open&&card&&setup&&latestPlan&&!card.setupPlanSnapshot&&!card.positionId&&!card.entryLocked&&!card.closed) {
      updateCard(card.id,inheritLinkedSetup(card,setup,latestPlan));
    }
  },[open,card,setup,latestPlan,updateCard]);
  const planChanged=!!snapshot&&!!latestPlan&&JSON.stringify(snapshot)!==JSON.stringify(latestPlan);
  const applyLatestPlan=()=>{
    if(card&&latestPlan)updateCard(card.id,refreshSetupPlan(card,latestPlan));
  };
  const sourceButton=(label:string,object:MarketObject|undefined)=>object&&onOpenSource
    ? <button type="button" className="pm-button" onClick={()=>onOpenSource(object)}>{label}</button> : <span>{label}</span>;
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
    <header className="pm-editor-heading pm-position-heading"><div><strong>Position Card</strong><small>{[card ? `${card.date} · Position ${card.sequence}` : '', setup?.name].filter(Boolean).join(' · ')}</small></div>
      <div className="pm-editor-heading-controls"><span className="pm-position-status">{card?.closed?'Closed':card?.entryLocked?'Open position':'Draft position'}</span><button type="button" className="pm-button pm-blue" disabled={!card||applying||busy||saving} onClick={()=>void addToCanvas()}>{applying?'Applying…':node?'Update canvas':'Add to canvas'}</button><button type="button" className="pm-icon" aria-label="Close position editor" onClick={onClose}>×</button></div>
    </header>
    <div className="pm-trade-object-detail">
      {node && <PositionPathButton objectId={node.id} onTrace={onClose} />}
      {card?<>
        {rules&&<section className="pm-view-section pm-trade-setup-context" aria-label="Setup plan">
          {Boolean(setup?.properties.direction)&&<p>Setup side · {String(setup?.properties.direction)}</p>}
          {(trigger||rules.trigger)&&<p>Trigger · {sourceButton(trigger?.name||'Setup',trigger||setup)} {rules.trigger}</p>}
          {(invalidation||rules.invalidation)&&<p>Invalidation · {invalidation&&sourceButton(invalidation.name,invalidation)} {rules.invalidation}</p>}
          {planChanged&&<div className="pm-plan-update"><span>Plan updated</span>
            {!card.entryLocked&&!card.closed&&!card.positionId&&<button type="button" className="pm-button" onClick={applyLatestPlan}>Apply to fields without manual edits</button>}
          </div>}
          {!!snapshot&&<dl className="pm-plan-sources">{setupPlanFields.filter(([key])=>card[key]||snapshot.values[key]).map(([key,label])=>{
            const inherited=snapshot.values[key]!==undefined&&card[key]===snapshot.values[key];
            const targetSource=key==='t1'&&snapshot.targetSourceId ? graph.objects.find(item=>item.id===snapshot.targetSourceId) : setup;
            return <div key={key}><dt>{label}</dt><dd>{inherited ? sourceButton(targetSource?.name||'Setup',targetSource) : card[key] ? 'Manual' : 'Cleared manually'}</dd></div>;
          })}</dl>}
        </section>}
        <div className="terminal-trade-dock is-inline pm-trade-card-host"><UnifiedTradeCard executionOnly key={card.id} card={card} tradeIndex={cards.findIndex(item=>item.id===card.id)} assetPrefix={card.underlyingAsset||assetPrefix}
          username={session?.userName||''} terminalSessionId={activeSessionId?String(activeSessionId):null}
          onChange={updates=>updateCard(card.id,updates)} onSaveDraft={save} onRemove={()=>{}} canRemove={false}
          isLocked={applying||busy||saving} getAuthHeaders={getAuthHeaders}/></div>
      </>:<p className="pm-trade-unavailable">This position card is unavailable. Close the editor and open a position from the canvas.</p>}
    </div>
  </div>;
}
