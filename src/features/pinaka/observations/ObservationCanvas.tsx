import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { ActionSpinner } from '@/components/UI/LoadingSpinners';
import { useNetra } from '@/context/NetraContext';
import { useMarketMap } from '../market/MarketMapContext';
import ObjectDimensionEditor from '../market/ObjectDimensionEditor';
import MarketMapCanvas from '../market/MarketMapCanvas';
import StrategyObjectEditor from '../market/StrategyObjectEditor';
import TradeObjectEditor from '../market/TradeObjectEditor';
import SetupObjectEditor from '../market/SetupObjectEditor';
import MarketObjectView from '../market/MarketObjectView';
import PropertyInput from '../market/PropertyInput';
import ConditionalCanvases from '../market/ConditionalCanvases';
import ObjectMethodPanel from '../market/ObjectMethodPanel';
import type { MarketObject, PropertyField } from '../market/types';

function CanvasToolbarIcon({kind}: {kind:'search'|'close'|'reset'|'save'}) {
  return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {kind==='search'?<><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/></>:kind==='close'?<path d="m6 6 12 12M18 6 6 18"/>:kind==='reset'?<><path d="M3 11a9 9 0 1 1 2 7"/><path d="M3 4v7h7"/></>:<><path d="M5 3h12l4 4v14H3V3Z"/><path d="M7 3v6h10V3M7 21v-8h10v8"/></>}
  </svg>;
}
function dateInput(value?: string | null) { return value ? value.slice(0,16) : ''; }
const localChartTime = () => { const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16); };
function ChartTimeInput({id,value,onChange}: {id:string;value:string;onChange:(value:string)=>void}) {
  return <div className="pm-chart-time"><label htmlFor={id}>Chart time</label><div className="pm-chart-time-controls"><input id={id} type="datetime-local" value={value} onChange={event=>onChange(event.target.value)}/><button type="button" className="pm-button pm-blue" onClick={()=>onChange(localChartTime())}>Now</button></div></div>;
}

export default function ObservationCanvas({toolbarHost}: {toolbarHost?:HTMLElement|null}) {
  const {graph,ontology,dirty,busy,saving,selectedId,select,operate,save,reset} = useMarketMap();
  const {selections} = useNetra();
  const types=ontology?.objectTypes.filter(type=>!['strategy','setup','trade'].includes(type.id))||[];
  const [kind,setKind]=useState('zone');
  const [timeframe,setTimeframe]=useState(()=>localStorage.getItem('pinaka:workbench-timeframe')||'HOURLY');
  const [subjectId,setSubjectId]=useState('');
  const [methodId,setMethodId]=useState('recordObservation');
  const [draft,setDraft]=useState<MarketObject|null>(null);
  const [specialDraft,setSpecialDraft]=useState<MarketObject|undefined>();
  const [editorVersion,setEditorVersion]=useState(0);
  const [panel,setPanel]=useState<'view'|'properties'|'interaction'|'strategy'|'setup'|'trade'|'scenarios'|null>(null);
  const [viewObjectId,setViewObjectId]=useState<string|null>(null);
  const [tradeObjectId,setTradeObjectId]=useState<string|null>(null);
  const [filter,setFilter]=useState('all');
  const [search,setSearch]=useState('');
  const [searchOpen,setSearchOpen]=useState(false);
  const searchButtonRef=useRef<HTMLButtonElement>(null);
  const [confirm,setConfirm]=useState<string|null>(null);
  const [focusObjectId,setFocusObjectId]=useState<string|null>(null);
  const workspaceRef=useRef<HTMLDivElement>(null);
  const toolDockRef=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const dock=toolDockRef.current,workspace=workspaceRef.current;
    if(!dock||!workspace)return;
    const controls=workspace.querySelector<HTMLElement>('.pm-canvas-view-controls');
    const measure=()=>{
      const tools=dock.querySelector<HTMLElement>('.pm-object-types');
      workspace.style.setProperty('--pm-tool-dock-width',`${Math.max(dock.getBoundingClientRect().width,(tools?.scrollWidth||0)+20)}px`);
      if(controls)workspace.style.setProperty('--pm-view-controls-width',`${controls.getBoundingClientRect().width}px`);
    };
    measure();
    const observer=new ResizeObserver(measure);observer.observe(dock);if(controls)observer.observe(controls);
    return()=>observer.disconnect();
  },[ontology]);
  const definition=types.find(type=>type.id===kind)||types[0];
  const current=draft||{id:'',type:kind,name:'',timeframe,status:definition?.defaultState||'Active',properties:{...definition?.defaultProperties},notes:'',chartTime:null,lowerPrice:null,upperPrice:null} as MarketObject;
  const selected=graph.objects.find(object=>object.id===selectedId);
  const viewed=graph.objects.find(object=>object.id===viewObjectId);
  const viewObject=(object:MarketObject)=>{select(object.id);setViewObjectId(object.id);setPanel('view');};
  const patch=(values:Partial<MarketObject>)=>setDraft({...current,...values});
  const changeTimeframe=(value:string)=>{setTimeframe(value);localStorage.setItem('pinaka:workbench-timeframe',value);patch({timeframe:value});};
  const openObject=(object:MarketObject)=>{
    if(object.type==='trade'){setTradeObjectId(object.id);setPanel('trade');select(object.id);return;}
    if(object.type==='setup'||object.type==='strategy'){setSpecialDraft(structuredClone(object));setEditorVersion(value=>value+1);setPanel(object.type);select(object.id);return;}
    const attachment=ontology?.objectTypes.find(type=>type.id===object.type)?.attachment;
    setSubjectId(attachment?graph.relationships.find(edge=>[attachment.relation,...Object.values(attachment.relationByType||{})].includes(edge.type)&&edge[attachment.direction==='incoming'?'targetId':'sourceId']===object.id&&edge.primary!==false)?.[attachment.direction==='incoming'?'sourceId':'targetId']||'':'');
    setKind(object.type);setDraft(structuredClone(object));setEditorVersion(value=>value+1);select(object.id);setPanel('properties');
  };
  useEffect(()=>{
    const handler=(event:Event)=>{const object=graph.objects.find(item=>item.id===(event as CustomEvent).detail?.id);if(object)openObject(object);};
    window.addEventListener('netra:edit-market-object',handler);
    return()=>window.removeEventListener('netra:edit-market-object',handler);
  },[graph]);
  useEffect(()=>{if(draft?.id&&!graph.objects.some(object=>object.id===draft.id)){setDraft(null);setPanel(null);}},[graph,draft?.id]);
  const openCreate=(type:string)=>{
    if(panel==='properties'&&kind===type&&!current.id){setPanel(null);return;}
    setDraft(null);setEditorVersion(value=>value+1);
    const attachment=ontology?.objectTypes.find(item=>item.id===type)?.attachment;
    setSubjectId(attachment?.types.includes(selected?.type||'')?selected!.id:attachment?.types.includes('market')?'MARKET':'');
    setKind(type);select(null);setPanel('properties');
  };
  const resetEditor=()=>{
    const original=current.id?graph.objects.find(object=>object.id===current.id):undefined;
    if(original)openObject(original);
    else{setDraft(null);setSubjectId('');setEditorVersion(value=>value+1);}
  };
  const openSpecial=(type:'strategy'|'setup'|'trade')=>{
    if(panel===type){setPanel(null);return;}
    setSpecialDraft(undefined);setEditorVersion(value=>value+1);
    if(type==='trade')setTradeObjectId(null);
    select(null);setPanel(type);
  };
  const submit=async()=>{
    const result=await operate({action:'upsert',object:current,...(definition?.attachment&&subjectId?{subjectId}:{}),acknowledgeReview:current.reviewRequired===false});
    if(result){setDraft(null);setPanel(null);select(result.objectId||null);setFocusObjectId(result.objectId||null);}
  };
  const visible=graph.objects.filter(object=>(filter==='all'||object.type===filter)&&`${object.name} ${object.id} ${object.timeframe}`.toLowerCase().includes(search.toLowerCase()));
  const keyboard=(event:KeyboardEvent<HTMLDivElement>)=>{
    if(event.key==='Escape'){setPanel(null);return;}
    if(!event.altKey||!['ArrowLeft','ArrowRight'].includes(event.key))return;
    event.preventDefault();
    const frames=ontology?.timeframes||[],index=frames.indexOf(current.timeframe);
    changeTimeframe(frames[(index+(event.key==='ArrowRight'?1:-1)+frames.length)%frames.length]);
  };
  const renderField=(field:PropertyField,showLabel=true)=><fieldset className="pm-property" key={field.id}>
    {showLabel&&<legend>{field.label}{field.required&&<span>Required</span>}</legend>}
    <PropertyInput field={field} value={current.properties[field.id]} onChange={value=>patch({properties:{...current.properties,[field.id]:value},observations:{...current.observations,[field.id]:'OBSERVED'}})}/>
    {!field.derived&&<select className="pm-observation-status" aria-label={`${field.label} observation status`} value={current.observations?.[field.id]||(current.properties[field.id]?'OBSERVED':'UNEVALUATED')} onChange={event=>patch({observations:{...current.observations,[field.id]:event.target.value}})}><option value="UNEVALUATED">Not evaluated</option><option value="OBSERVED">Observed</option><option value="NOT_APPLICABLE">Not applicable</option><option value="OBSERVED_ABSENCE">Observed absence</option></select>}
  </fieldset>;
  if(!ontology)return <div className="pinaka-market-workspace pm-unavailable">Market object definitions are unavailable.</div>;
  const editorHeading=<div className="pm-information-heading"><input aria-label="Object name" title="Edit object name" value={current.name} placeholder={`${current.id?'Edit':'New'} ${definition?.name}`} onChange={event=>patch({name:event.target.value})}/><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="m16 3 5 5-12 12-6 1 1-6Z"/></svg></div>;
  const identityField=definition.identityField||definition.groups.flatMap(group=>group.fields).find(field=>field.id===(current.type==='zone'?'family':'identity'))?.id||definition.card?.summaryFields[0];
  const identityValue=identityField?current.properties[identityField]:undefined;
  const hasIdentity=Array.isArray(identityValue)?identityValue.length>0:identityValue!=null&&String(identityValue).trim()!=='';
  const applyDisabled=busy||saving||!hasIdentity;
  const rightHeading=<header className="pm-editor-heading pm-object-form-heading">
    <small className="pm-object-definition" title={definition?.description}>{definition?.description}</small>
    <div className="pm-object-header-actions">
      <button type="button" className="pm-icon pm-object-reset" aria-label="Reset object form" title={current.id?'Restore saved object values':'Clear object draft'} disabled={busy||saving} onClick={resetEditor}><CanvasToolbarIcon kind="reset"/></button>
      <button type="button" className="pm-icon pm-object-add" aria-label={current.id?'Update object':'Add object'} title={current.id?'Update object':'Add object'} disabled={applyDisabled} aria-busy={busy} onClick={()=>void submit()}>{busy?<ActionSpinner micro showLabel={false} label="Applying object"/>:<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>}</button>
      <button type="button" className="pm-icon pm-object-close" aria-label="Close object editor" title="Close" onClick={()=>setPanel(null)}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>
    </div>
  </header>;
  const commonFields=<div className="pm-timeframes pm-information-timeframes" aria-label="Object timeframe">{ontology.timeframes.map(frame=><button key={frame} type="button" aria-pressed={current.timeframe===frame} onClick={()=>changeTimeframe(frame)}>{({WEEKLY:"1W",DAILY:"1D",HOURLY:"1H"} as Record<string,string>)[frame]||frame}</button>)}</div>;
  const sidebarFields=<div className="pm-information-coordinates">
    {!!definition.coordinateFields?.length&&<div className="pm-information-prices">{definition.coordinateFields.map(field=>field==='extentTime'?<label key={field}>Extent time<input type="datetime-local" value={dateInput(current.extentTime)} onChange={event=>patch({extentTime:event.target.value})}/></label>:<label key={field}>{({lowerPrice:'Lower / line price',upperPrice:'Upper price',originPrice:'Origin price',extentPrice:'Current extent price'} as Record<string,string>)[field]||field}<input type="number" min="0" step="any" placeholder="Optional" value={current[field as keyof MarketObject] as string|number??''} onChange={event=>patch({[field]:event.target.value})}/></label>)}</div>}
    <ChartTimeInput id="pm-object-chart-time" value={dateInput(current.chartTime)} onChange={value=>patch({chartTime:value})}/>
    {definition?.attachment&&<label>{definition.attachment.label}<select value={subjectId} onChange={event=>setSubjectId(event.target.value)}><option value="">Choose subject</option>{definition.attachment.types.includes('market')&&<option value="MARKET">{graph.market.asset} · Whole market</option>}{graph.objects.filter(object=>object.id!==current.id&&definition.attachment!.types.includes(object.type)).map(object=><option key={object.id} value={object.id}>{object.name} · {object.id}</option>)}</select></label>}
    <label>Status<select value={current.status} onChange={event=>patch({status:event.target.value})}>{[...new Set([current.status,...definition.lifecycleStates])].map(state=><option key={state}>{state}</option>)}</select></label>
    <label className="pm-review-check"><input type="checkbox" checked={!!current.hypothetical} onChange={event=>patch({hypothetical:event.target.checked})}/>Hypothetical / possible development</label>
  </div>;
  const reviewControl = current.reviewRequired ? <label className="pm-review-check"><input type="checkbox" checked={false} onChange={()=>patch({reviewRequired:false})}/> I have reassessed the flagged dependencies</label> : null;
  const editorFooter=<footer className="pm-editor-actions">{current.id&&<button type="button" className="pm-button" onClick={()=>{setMethodId('recordObservation');setPanel('interaction');}}>Record interaction</button>}<button type="button" className="pm-button pm-blue" disabled={applyDisabled} onClick={()=>void submit()}>{busy?'Applying…':current.id?'Update object':'Add Object'}</button></footer>;
  const toolRail=<div ref={toolDockRef} className="pm-canvas-tool-dock" role="toolbar" aria-label="Market object tools"><div className="pm-workspace-rail"><nav className="pm-object-types" aria-label="Create market object">{types.map(type=><button key={type.id} type="button" style={{'--pm-tool-colour':type.colour} as CSSProperties} aria-expanded={panel==='properties'&&kind===type.id} aria-pressed={panel==='properties'&&kind===type.id} onClick={()=>openCreate(type.id)}>{type.name}</button>)}{(['strategy','setup','trade'] as const).map(type=><button key={type} type="button" style={{'--pm-tool-colour':ontology.objectTypes.find(item=>item.id===type)?.colour} as CSSProperties} aria-expanded={panel===type} aria-pressed={panel===type} onClick={()=>openSpecial(type)}>{ontology.objectTypes.find(item=>item.id===type)?.name||type}</button>)}</nav></div></div>;
  const toolbar=<header className="pm-map-bar">

        <select data-active={filter!=='all'||undefined} aria-label="Filter market objects" title="Filter objects" value={filter} onChange={event=>setFilter(event.target.value)}><option value="all">All</option>{ontology.objectTypes.map(type=><option key={type.id} value={type.id}>{type.name}</option>)}</select>
        <div className={`pm-canvas-search${search?' has-query':''}`} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node|null))setSearchOpen(false);}}>
          {searchOpen&&<input autoFocus type="search" aria-label="Find market object" placeholder="Find object…" value={search} onChange={event=>setSearch(event.target.value)} onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();setSearchOpen(false);searchButtonRef.current?.focus();}}}/>}
          <button ref={searchButtonRef} type="button" className="pm-button pm-toolbar-icon" aria-label={searchOpen?'Collapse object search':'Search objects'} aria-expanded={searchOpen} title={search?`Search: ${search}`:'Search objects'} onClick={()=>setSearchOpen(previous=>!previous)}><CanvasToolbarIcon kind={searchOpen?'close':'search'}/></button>
        </div>
        <button type="button" className="pm-button pm-red pm-toolbar-icon" aria-label="Reset market canvas" title="Reset market canvas" aria-pressed={confirm==='reset'} disabled={!dirty||busy||saving} onClick={()=>setConfirm('reset')}><CanvasToolbarIcon kind="reset"/></button>
        <button type="button" className="pm-button pm-blue pm-toolbar-icon" aria-label="Save Market" title="Save Market (⌘/Ctrl S)" aria-busy={saving} disabled={!dirty||busy||saving} onClick={()=>void save()}>{saving?<ActionSpinner micro showLabel={false} label="Saving market"/>:<CanvasToolbarIcon kind="save"/>}</button>
      </header>;
  return <div className="pinaka-market-workspace pm-canvas-workspace" ref={workspaceRef}>
    <section className="pm-map" aria-label="Market Canvas">
      {toolbarHost?createPortal(toolbar,toolbarHost):toolbar}
      <div className="pm-canvas-surface">
        <div className="pm-canvas-editor pm-canvas-trade-editor" hidden={panel!=='trade'} role="region" aria-label="Trade object editor" data-market-object="trade" style={{'--pm-blue':ontology.objectTypes.find(item=>item.id==='trade')?.colour} as CSSProperties} onKeyDown={event=>{if(event.key==='Escape')setPanel(null);}}>
          <TradeObjectEditor open={panel==='trade'} objectId={tradeObjectId} onClose={()=>setPanel(null)} onApplied={(id,close)=>{select(id);setFocusObjectId(id);if(close)setPanel(null);}}/>
        </div>
        {toolRail}
        <MarketMapCanvas highlightSetupId={panel==='view'&&viewed?.type==='setup'?viewed.id:null} onScenarios={()=>setPanel(panel==='scenarios'?null:'scenarios')} objects={visible} focusObjectId={focusObjectId} onView={viewObject} onOpen={openObject} onInteract={object=>{if(object.type==='trade'){viewObject(object);return;}select(object.id);setMethodId('recordObservation');setPanel('interaction');}} onDelete={setConfirm}/>
        {panel==='view'&&viewed&&<section className="pm-canvas-editor pm-canvas-toolbox" role="region" aria-label={`View ${viewed.name}`} data-market-object={viewed.type} style={{'--pm-blue':ontology.objectTypes.find(type=>type.id===viewed.type)?.colour} as CSSProperties} onKeyDown={event=>{if(event.key==='Escape')setPanel(null);}}>
          <MarketObjectView object={viewed} onClose={()=>setPanel(null)} onEdit={()=>openObject(viewed)} onOpen={viewObject} onInteract={(method)=>{setMethodId(method||'recordObservation');select(viewed.id);setPanel('interaction');}}/>
        </section>}
        <div className="pm-canvas-editor pm-canvas-toolbox" hidden={!['properties','strategy','setup'].includes(panel||'')} role="region" aria-label="Market tool editor"
          data-market-object={panel==='properties'?definition?.id:panel||undefined}
          style={{'--pm-blue':ontology.objectTypes.find(type=>type.id===(panel==='properties'?kind:panel))?.colour} as CSSProperties}
          onKeyDown={event=>{if(event.key==='Escape')setPanel(null);}}>
          <div className="pm-toolbox-view" hidden={panel!=='properties'} onKeyDown={keyboard}>
            <ObjectDimensionEditor key={`${definition.id}-${current.id||'new'}-${editorVersion}`} definition={definition} object={current} heading={editorHeading} footer={editorFooter} commonFields={commonFields} sidebarFields={sidebarFields} rightHeading={rightHeading} reviewControl={reviewControl} onPatch={patch} renderField={renderField}/>
          </div>
          <div className="pm-toolbox-view" hidden={panel!=='strategy'}>
            {panel==='strategy'&&<StrategyObjectEditor key={`strategy-${editorVersion}`} object={specialDraft} onClose={()=>setPanel(null)} onApplied={id=>{setPanel(null);setFocusObjectId(id);}}/>}
          </div>
          <div className="pm-toolbox-view" hidden={panel!=='setup'}>
            {panel==='setup'&&<SetupObjectEditor key={`setup-${editorVersion}`} object={specialDraft} onClose={()=>setPanel(null)} onOpenStrategy={()=>openSpecial('strategy')} onApplied={id=>{setPanel(null);setFocusObjectId(id);}}/>}
          </div>
        </div>
        {panel==='scenarios'&&<section className="pm-canvas-editor pm-canvas-toolbox" aria-label="Conditional canvases"><ConditionalCanvases onClose={()=>setPanel(null)}/></section>}
        {panel==='interaction'&&selected&&<section className={['trade','strategy'].includes(selected.type)?'pm-canvas-interaction-panel':'pm-canvas-editor pm-canvas-toolbox'} aria-label={`Record event on ${selected.name}`} data-market-object={selected.type} style={{'--pm-blue':ontology.objectTypes.find(type=>type.id===selected.type)?.colour} as CSSProperties}>
          <ObjectMethodPanel key={`${selected.id}-${methodId}`} object={selected} initialMethod={methodId} onClose={()=>setPanel(null)}/>
        </section>}
        {confirm&&<div className="pm-canvas-confirm" role="alertdialog" aria-modal="true" aria-label={confirm==='reset'?'Discard unsaved market changes':'Delete market object'} onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();setConfirm(null);workspaceRef.current?.querySelector<HTMLElement>('.pm-market-canvas')?.focus({preventScroll:true});}}}><span>{confirm==='reset'?'Discard unsaved market changes?':'Delete this object and its relationships from the draft?'}</span><button autoFocus type="button" className="pm-button pm-red" disabled={busy||saving} onClick={async()=>{if(confirm==='reset'){reset();setDraft(null);setPanel(null);setConfirm(null);}else if(await operate({action:'delete',objectId:confirm})){setConfirm(null);if(selectedId===confirm){select(null);setDraft(null);setPanel(null);}workspaceRef.current?.querySelector<HTMLElement>('.pm-market-canvas')?.focus({preventScroll:true});}}}>{confirm==='reset'?'Discard changes':'Delete'}</button><button type="button" className="pm-button" onClick={()=>{setConfirm(null);workspaceRef.current?.querySelector<HTMLElement>('.pm-market-canvas')?.focus({preventScroll:true});}}>Cancel</button></div>}
      </div>
      {(Array.isArray(selections.executionObservations?.observations)&&selections.executionObservations.observations.length>0||Array.isArray(selections.executionObservations?.zones)&&selections.executionObservations.zones.length>0)&&<details className="pm-legacy"><summary>Earlier saved observations · preserved</summary><p>Earlier observations remain in this session and available to Maya.</p>{(selections.executionObservations?.observations as Array<Record<string,string>>||[]).map((item,index)=><div key={item.id||index}><strong>{item.dimensionName||item.dimensionId}</strong><span>{item.timeframe} · {item.value} {item.note||''}</span></div>)}{(selections.executionObservations?.zones as Array<Record<string,unknown>>||[]).map((zone,index)=><div key={index}><strong>{String(zone.zoneId||'Zone')}</strong><span>{String(zone.role||'')} · {String(zone.sourceTimeframe||'')}</span></div>)}</details>}
    </section>
  </div>;
}
