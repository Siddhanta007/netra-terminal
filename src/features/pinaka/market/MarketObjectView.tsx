import StrategyVariantDetails from './StrategyVariantDetails';
import {useEffect,useState,type ReactNode} from 'react';
import {useNetra} from '@/context/NetraContext';
import {useNetraUtils} from '@/hooks/useNetraUtils';
import {API_BASE} from '@/utils/constants';
import {tradeCardsStorageKey} from '@/features/trades/helpers';
import type {TradeCard} from '@/features/trades/types';
import {useMarketMap} from './MarketMapContext';
import {conditionText} from './conditionText';
import type {Condition} from './types';
import CrossMarketReference from './CrossMarketReference';
import ObjectMethodPanel from './ObjectMethodPanel';
import {ObjectInformation} from './ObjectWorkbenchLayout';
import {setupInsight} from './canvasInsights';
import {describeSetupTrigger, setupReference} from './setupPlan';
import type {MarketObject} from './types';

/** Object properties, relationships and event tools share one inspector. */
export default function MarketObjectView({object,onEdit,onOpen,onClose,propertyEditor,initialMethod,nameEditor,actions}: {
  object:MarketObject;onEdit:()=>void;onOpen:(object:MarketObject)=>void;onClose:()=>void;propertyEditor?:ReactNode|((actionsHost:HTMLElement|null)=>ReactNode);initialMethod?:string;nameEditor?:ReactNode;actions?:ReactNode;
}) {
  const {graph,saved,ontology,operate,strategies,attachMayaSetup}=useMarketMap();
  const [tab,setTab]=useState(initialMethod ? 'events' : 'properties');
  const [eventMethod,setEventMethod]=useState(initialMethod || '');
  const [evaluation,setEvaluation]=useState<Record<string,{result:string}>|null>(null);
  const [relationshipType,setRelationshipType]=useState('');
  const [editorActionsHost,setEditorActionsHost]=useState<HTMLDivElement|null>(null);
  useEffect(()=>{if(propertyEditor&&!initialMethod)setTab('properties');},[!!propertyEditor,initialMethod]);
  const {activeSessionId}=useNetra();
  const {getAuthHeaders}=useNetraUtils();
  const [position,setPosition]=useState<{card?:TradeCard;state?:Record<string,string>}|null>(null);
  const [positionError,setPositionError]=useState('');
  const [loading,setLoading]=useState(false);
  useEffect(()=>{
    if(object.type!=='trade')return;
    const controller=new AbortController();
    setPosition(null);setPositionError('');
    try {
      const cards=JSON.parse(localStorage.getItem(tradeCardsStorageKey(activeSessionId))||'[]') as TradeCard[];
      const card=cards.find(item=>item.id===object.properties.clientPositionId);
      if(card)setPosition({card});
    }catch{/* Saved position data can still be read from the ledger. */}
    if(!activeSessionId)return;
    setLoading(true);
    void fetch(`${API_BASE}/api/ledger/positions?source_session_id=${encodeURIComponent(activeSessionId)}`,{headers:getAuthHeaders(),signal:controller.signal})
      .then(async response=>{if(!response.ok)throw new Error('Saved position details could not load.');return response.json();})
      .then((rows:Array<{client_position_id:string;presentation?:TradeCard;state:Record<string,string>}>)=>{
        if(controller.signal.aborted)return;
        const saved=rows.find(item=>item.client_position_id===object.properties.clientPositionId);
        if(saved)setPosition({card:saved.presentation,state:saved.state});
      }).catch(error=>{if(!controller.signal.aborted)setPositionError(error.message);})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return()=>controller.abort();
  },[object.id,object.properties.clientPositionId,object.type,activeSessionId,getAuthHeaders]);
  const definition=ontology?.objectTypes.find(type=>type.id===object.type);
  const sharedCard=['trade','strategy'].includes(object.type);
  const tabs = ['properties', 'events', 'relationships', 'history'];
  const events = [...(object.events ?? [])].reverse();
  const history = events.filter(event => event.previousState.status !== event.updatedState.status || !!event.relationshipId);
  const links=graph.relationships.filter(link=>link.sourceId===object.id||link.targetId===object.id);
  const relationshipTypes = [...new Set(links.map(link=>link.type))];
  const visibleLinks = links.filter(link=>!relationshipType || link.type === relationshipType);
  const format=(value:unknown):string=>{
    if(Array.isArray(value))return value.map(format).join(', ');
    const referenced=graph.objects.find(item=>item.id===value);
    if(referenced)return referenced.name;
    if(typeof value==='object'&&value!==null)return 'op' in value?conditionText(value as Condition,graph,ontology):'text' in value?String(value.text):JSON.stringify(value);
    return String(value??'');
  };
  const library=object.type==='strategy'?strategies.find(item=>item.id===object.properties.strategyId):undefined;
  const variant=library?.variants.find(item=>item.id===object.properties.variantId);
  const setupStrategy=object.type==='setup'?graph.objects.find(item=>item.id===links.find(link=>link.type==='uses_strategy'&&link.sourceId===object.id)?.targetId):undefined;
  const linkedSetups=object.type==='strategy'?graph.objects.filter(item=>item.type==='setup'&&links.some(link=>link.type==='uses_strategy'&&link.sourceId===item.id)):[];
  const card=position?.card;
  const setupTrigger=object.type==='setup'?setupReference(graph,object.id,'entry_reference'):undefined;
  const setupRules=object.type==='setup'?describeSetupTrigger(object,setupTrigger,graph,ontology):undefined;
  const decision=object.type==='setup'?setupInsight(object,graph,ontology):undefined;
  const heading=<header className="pm-inspector-rail">
    <div className="pm-inspector-rail-name">{nameEditor || <span className="pm-inspector-name">{object.name}</span>}</div>
    <div className="pm-inspector-rail-controls">
    <nav className="pm-inspector-tabs" aria-label="Object inspector">{tabs.map(id=><button key={id} type="button" aria-pressed={tab===id} onClick={()=>setTab(id)}>{id[0].toUpperCase()+id.slice(1)}</button>)}</nav>
    {object.type === 'setup' && <button type="button" className="pm-button"
      disabled={!saved.objects.some(item => item.id === object.id && item.type === 'setup')}
      title="Attach the saved setup to Maya"
      onClick={() => { attachMayaSetup(object.id); onClose(); }}>Ask Maya</button>}
    {actions || <div className="pm-editor-heading-controls">
      {tab==='properties'&&typeof propertyEditor==='function'&&<div className="pm-setup-header-actions" ref={setEditorActionsHost}/>}
      {!propertyEditor&&<button type="button" className="pm-button" onClick={()=>{setTab('properties');onEdit();}}>Edit</button>}
      <button type="button" className="pm-icon" aria-label="Close object view" onClick={onClose}>×</button>
    </div>}
    </div>
  </header>;
  const sidebar=<aside className="pm-inspector-sidebar" aria-label={tab}>
    {tab==='events' ? <div className="pm-inspector-list">
      <button type="button" className="pm-button" aria-pressed={!eventMethod} onClick={()=>setEventMethod('')}>Recorded events</button>
      {definition?.methods.map(method=><button key={method.id} type="button" className="pm-button"
        disabled={object.status==='Archived'} aria-pressed={eventMethod===method.id} onClick={()=>setEventMethod(method.id)}>{method.label}</button>)}
    </div> : tab==='relationships' ? <div className="pm-inspector-list">
      <button type="button" className="pm-button" aria-pressed={!relationshipType} onClick={()=>setRelationshipType('')}>All relationships</button>
      {relationshipTypes.map(type=><button key={type} type="button" className="pm-button" aria-pressed={relationshipType===type}
        onClick={()=>setRelationshipType(type)}>{ontology?.relationshipTypes.find(item=>item.id===type)?.label||type}</button>)}
    </div> : <ObjectInformation object={object} definition={definition}/>}
  </aside>;
  const content=tab==='properties'&&propertyEditor ? <div className="pm-inspector-property-editor">{typeof propertyEditor==='function'?propertyEditor(editorActionsHost):propertyEditor}</div>
    : <div className="pm-inspector-columns">{sidebar}<div className="pm-object-view-scroll">{tab==='properties'&&<>
      {object.type==='strategy'&&<section className="pm-playbook-read">
        <div className="pm-strategy-meta"><span>{String(object.properties.strategyVersion||'')}</span><span>{variant?.name||String(object.properties.variantId||'No variant selected')}</span></div>
        {library?.summary&&<p className="pm-playbook-premise">{library.summary}</p>}
        {!!library?.operator_checks?.length&&<><h4>Required evidence</h4><ul className="pm-strategy-checks">{library.operator_checks.map((check,index)=><li key={index}>{check}</li>)}</ul></>}
        <StrategyVariantDetails variant={variant} />
        {!!library?.warnings?.length&&<details className="pm-playbook-section"><summary>Playbook notes</summary>{library.warnings.map((warning,index)=><p key={index}>{warning}</p>)}</details>}
        {!!linkedSetups.length&&<div className="pm-playbook-section"><h4>Linked opportunities</h4>{linkedSetups.map(item=><button key={item.id} type="button" className="pm-view-link" onClick={()=>onOpen(item)}>{item.name}<small>{item.status} ↗</small></button>)}</div>}
        {!library&&<p className="pm-view-muted">Library details are unavailable. The saved strategy reference is preserved.</p>}
      </section>}
      {setupStrategy&&<button type="button" className="pm-view-link" onClick={()=>onOpen(setupStrategy)}><span>Playbook · {setupStrategy.name}</span><small>↗</small></button>}
      {decision&&<section className="pm-setup-decision" aria-label="Next decision">
        <strong>{decision.message}</strong>{decision.review&&<p className="pm-view-warning">{decision.review}</p>}
        {setupTrigger&&<button type="button" className="pm-view-link" onClick={()=>onOpen(setupTrigger)}>Trigger ↗ {setupTrigger.name}</button>}
        {setupRules?.invalidation&&<p>Invalidation · {setupRules.invalidation}</p>}
      </section>}
      <dl className="pm-view-values">
        {object.hypothetical&&<div><dt>Evidence status</dt><dd>Hypothesis · not an observed fact</dd></div>}
        {object.originPrice!=null&&<div><dt>Origin</dt><dd>{object.originPrice} · {object.chartTime}</dd></div>}{object.extentPrice!=null&&<div><dt>Current extent</dt><dd>{object.extentPrice} · {object.extentTime}</dd></div>}
        {object.lowerPrice!=null&&<div><dt>Lower / line price</dt><dd>{object.lowerPrice}</dd></div>}
        {object.upperPrice!=null&&<div><dt>Upper price</dt><dd>{object.upperPrice}</dd></div>}
        {object.chartTime&&<div><dt>Chart time</dt><dd>{object.chartTime.replace('T',' ')}</dd></div>}
        {!['trade','strategy'].includes(object.type)&&definition?.groups.flatMap(group=>group.fields).filter(field=>!field.eventLevel&&object.properties[field.id]!==undefined&&String(object.properties[field.id]).length&&!['UNEVALUATED','NOT_APPLICABLE','OBSERVED_ABSENCE'].includes(object.observations?.[field.id]||'')).map(field=><div key={field.id}><dt>{field.label}</dt><dd>{format(object.properties[field.id])}</dd></div>)}
        {card&&Object.entries({'Side':card.side,'Mode':card.executionMode,'Asset':card.underlyingAsset,'Instrument':card.instrumentKind,'Entry price':card.entry,'Initial quantity':card.qty,'Stop':card.sl,'Target 1':card.t1,'Target 2':card.t2,'Target 3':card.t3,'Target 4':card.t4,'Exit price':card.exitPrice,'Position':card.closed?'Closed':'Open / draft',...position?.state}).filter(([,value])=>value!==undefined&&value!==null&&value!=='').map(([key,value])=><div key={key}><dt>{key.replace(/_/g,' ')}</dt><dd>{String(value)}</dd></div>)}
      </dl>
      {loading&&<p className="pm-view-muted" role="status">Loading saved position…</p>}
      {positionError&&<p className="pm-view-muted" role="alert">{positionError}</p>}
      {(object.notes||card?.notes)&&<section className="pm-view-section"><h4>Notes / evidence</h4><p>{object.notes||card?.notes}</p></section>}
      {!!card?.addEntries?.length&&<section className="pm-view-section"><h4>Added entries</h4>{card.addEntries.map(entry=><p key={entry.id}>{entry.date} {entry.time} · {entry.qty} at {entry.price}</p>)}</section>}
      {!!card?.partialExits?.length&&<section className="pm-view-section"><h4>Partial exits</h4>{card.partialExits.map(exit=><p key={exit.id}>{exit.date} {exit.time} · {exit.qty} at {exit.price}</p>)}</section>}
      {object.legacyProperties&&Object.keys(object.legacyProperties).length>0&&<details className="pm-view-section"><summary>Earlier properties · preserved</summary>{Object.entries(object.legacyProperties).map(([key,value])=><p key={key}>{key}: {format(value)}</p>)}</details>}
      {Object.entries(object.observations||{}).filter(([,state])=>state!=='OBSERVED').map(([key,state])=><p className="pm-view-muted" key={key}>{definition?.groups.flatMap(group=>group.fields).find(field=>field.id===key)?.label||key} · {state.replace(/_/g,' ').toLowerCase()}</p>)}
      {!sharedCard&&definition?.groups.some(group=>group.fields.some(field=>field.kind==='condition'))&&<section className="pm-view-section"><button type="button" className="pm-button" onClick={async()=>{const result=await operate({action:'evaluate_conditions',objectId:object.id});if(result)setEvaluation((result as unknown as {evaluation:Record<string,{result:string}>}).evaluation);}}>Evaluate conditions</button>{evaluation&&Object.entries(evaluation).map(([key,result])=><p key={key}>{key}: {result.result}</p>)}</section>}
      </>}
      {tab==='relationships'&&<section className="pm-view-section">{visibleLinks.length?visibleLinks.map(link=>{
        const all=[...graph.objects,...(graph.externalObjects||[]),{id:'MARKET',name:graph.market.asset}];
        const other=graph.objects.find(item=>item.id===(link.sourceId===object.id?link.targetId:link.sourceId));
        const [from,to]=link.type==='uses_strategy'?[link.targetId,link.sourceId]:[link.sourceId,link.targetId];
        const source=all.find(item=>item.id===from),target=all.find(item=>item.id===to);
        return <button type="button" key={link.id} className="pm-view-link" onClick={()=>other&&onOpen(other)}><span>{source?.name} → <b>{link.name||(link.type==='uses_strategy'?'Applies strategy':ontology?.relationshipTypes.find(type=>type.id===link.type)?.label)||link.type}</b> → {target?.name}{link.priority?` · ${link.priority}`:''}{link.alignment?` · ${link.alignment}`:''}{link.structuralRole?` · ${link.structuralRole}`:''}{link.fulfillmentCriterion?` · ${link.fulfillmentCriterion}`:''}{link.fulfillmentPrice!=null?` @ ${link.fulfillmentPrice}`:''}</span><small>{link.status} ↗</small></button>;
      }):<p className="pm-view-muted">No relationships recorded.</p>}{object.type==='pattern'&&object.properties.classification==='SMT Divergence'&&<CrossMarketReference objectId={object.id}/>}</section>}
      {object.reviewRequired&&<p className="pm-view-warning">Review required: {object.reviewReasons?.map(reason=>reason.reason).join(' · ')}</p>}
      {tab==='events' && eventMethod && <ObjectMethodPanel key={`${object.id}-${eventMethod}`} object={object} initialMethod={eventMethod} inline
        onClose={()=>setEventMethod('')} onRecorded={()=>setEventMethod('')}/>}
      {tab === 'events' && !eventMethod && <section className="pm-view-section">
          {events.length ? events.map(event => <details key={event.id}>
            <summary>{definition?.methods.find(method => method.id === event.method)?.label || event.method} · {event.eventTime.replace('T', ' ')}</summary>
            {event.evidence && <p>{event.evidence}</p>}
            {event.relationshipId && <p>{(() => {
              const relationship = links.find(link => link.id === event.relationshipId);
              const target = graph.objects.find(item => item.id === relationship?.targetId);
              return target ? `Protection · ${target.name}` : `Relationship · ${event.relationshipId}`;
            })()}</p>}
            <dl>{Object.entries(event.dimensions || {}).map(([key, value]) => <div key={key}>
              <dt>{definition?.groups.flatMap(group => group.fields).find(field => field.id === key)?.label || key}</dt><dd>{format(value)}</dd>
            </div>)}</dl>
            {event.relatedObjectIds?.map(id => {
              const evidence = graph.objects.find(item => item.id === id);
              return evidence && <button type="button" key={id} className="pm-view-link" onClick={()=>onOpen(evidence)}>{evidence.name}</button>;
            })}
          </details>) : <p className="pm-view-muted">No events recorded.</p>}
        </section>}
      {tab === 'history' && <section className="pm-view-section">
        {object.createdAt && <p>Created · {object.createdAt.replace('T', ' ')}</p>}
        {history.map(event => <p key={event.id}>
          {event.relationshipId ? 'Protection failed' : `${event.previousState.status} → ${event.updatedState.status}`} · {event.eventTime.replace('T', ' ')}
        </p>)}
        {!!object.interactions?.length && <details><summary>Earlier interactions</summary>{object.interactions.map(item=><p key={item.id}>{item.label} · {item.chartTime.replace('T',' ')}{item.evidence ? ` · ${item.evidence}` : ''}</p>)}</details>}
        {!object.createdAt && !history.length && !object.interactions?.length && <p className="pm-view-muted">No history recorded.</p>}
      </section>}
    </div></div>;
  return <div className="pm-object-view">{heading}{content}</div>;
}
