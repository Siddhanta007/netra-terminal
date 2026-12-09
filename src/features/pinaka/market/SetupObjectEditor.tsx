import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useMarketMap } from './MarketMapContext';
import ObjectWorkbenchLayout from './ObjectWorkbenchLayout';
import PropertyInput from './PropertyInput';
import ProjectedMoveSwitch from './ProjectedMoveSwitch';
import { describeSetupTrigger, setupCondition, setupReference } from './setupPlan';
import type { MarketObject, PropertyValue } from './types';

type Props = {
  object?: MarketObject;
  inline?: boolean;
  actionsHost?: HTMLElement | null;
  onClose: () => void;
  onOpenSource: (object: MarketObject) => void;
  onApplied: (id: string | null) => void;
  onOpenTrade: (id: string) => void;
};

export default function SetupObjectEditor({object,inline=false,actionsHost,onClose,onOpenSource,onApplied,onOpenTrade}: Props) {
  const {graph,ontology,strategies,operate,busy,saving,select}=useMarketMap();
  const definition=ontology?.objectTypes.find(type=>type.id==='setup');
  const initial=():MarketObject=>object?structuredClone(object):{
    id:'',type:'setup',name:'',timeframe:localStorage.getItem('pinaka:workbench-timeframe')||'HOURLY',
    status:'Watching',notes:'',properties:{underlyingAsset:graph.market.asset,instrumentType:'Spot'},
  };
  const linkedStrategy=graph.relationships.find(edge=>edge.type==='uses_strategy'&&edge.sourceId===object?.id)?.targetId || '';
  const linkedTrigger=object&&setupReference(graph,object.id,'entry_reference');
  const linkedInvalidation=object&&setupReference(graph,object.id,'invalidation_reference');
  const linkedObjective=object ? setupReference(graph,object.id,'objective_for')?.id || '' : '';
  const [draft,setDraft]=useState(initial);
  const [triggerChoice,setTriggerChoice]=useState<string>();
  const [invalidationChoice,setInvalidationChoice]=useState<string>();
  const triggerId=triggerChoice??linkedTrigger?.id??'';
  const invalidationId=invalidationChoice??linkedInvalidation?.id??'';
  const [objectiveId,setObjectiveId]=useState(linkedObjective);
  const [manualObjective,setManualObjective]=useState(!linkedObjective&&object?.properties.objectivePrice!=null);
  const [path,setPath]=useState<MarketObject[]|null>(null);
  const fields=definition?.groups.flatMap(group=>group.fields)||[];
  const strategyObjects=graph.objects.filter(item=>item.type==='strategy');
  const zones=graph.objects.filter(item=>item.type==='zone');
  const references=graph.objects.filter(item=>item.type==='zone'||item.type==='pattern');
  const trigger=references.find(item=>item.id===triggerId);
  const ownInvalidation=references.find(item=>item.id===invalidationId);
  const invalidationSource=ownInvalidation??trigger;
  const selectedStrategy=strategyObjects.find(item=>item.id===linkedStrategy);
  const playbook=strategies.find(item=>item.id===selectedStrategy?.properties.strategyId);
  const variant=playbook?.variants.find(item=>item.id===selectedStrategy?.properties.variantId);
  const {trigger:triggerText,invalidation}=describeSetupTrigger(draft,trigger,graph,ontology,ownInvalidation??null);
  const props=draft.properties;
  const hasSide=props.direction==='Long'||props.direction==='Short';
  const isOption=props.instrumentType==='Options';
  const isContract=isOption||props.instrumentType==='Futures';
  const tradeReady=hasSide&&!!(linkedStrategy||props.strategyId)&&!draft.hypothetical&&!!props.underlyingAsset&&!!props.instrumentType&&(isContract
    ? !!props.executionSide&&!!props.contractExpiry&&(!isOption||!!props.strike&&!!props.optionRight)
    : hasSide);
  const patch=(key:string,value:PropertyValue)=>setDraft(previous=>({...previous,properties:{...previous.properties,[key]:value}}));
  const changeStatus=(status:string)=>setDraft(previous=>{
    const properties={...previous.properties};
    if(fields.find(item=>item.id==='qualification')?.options?.includes(status))properties.qualification=status;
    else delete properties.qualification;
    return {...previous,status,properties};
  });
  const reset=()=>{setDraft(initial());setTriggerChoice(undefined);setInvalidationChoice(undefined);setObjectiveId(linkedObjective);setManualObjective(!linkedObjective&&object?.properties.objectivePrice!=null);setPath(null);};
  const submit=async(openTrade=false)=>{
    if(busy||saving||!hasSide||openTrade&&!tradeReady)return;
    const setupLinks:Record<string,string>={};
    if(triggerChoice!==undefined&&triggerId!==(linkedTrigger?.id??''))setupLinks.entry_reference=triggerId;
    if(invalidationChoice!==undefined&&invalidationId!==(linkedInvalidation?.id??''))setupLinks.invalidation_reference=invalidationId;
    if(objectiveId!==linkedObjective)setupLinks.objective_for=objectiveId;
    const result=await operate({action:'upsert',object:draft,setupLinks});
    if(!result?.objectId)return;
    select(result.objectId);
    if(openTrade)onOpenTrade(result.objectId);
    else onApplied(result.objectId);
  };
  const field=(id:string)=>{
    const definition=fields.find(item=>item.id===id);
    if(!definition)return null;
    return <fieldset key={id} className="pm-property"><legend>{definition.label}</legend>
      <PropertyInput field={definition} value={props[id]} onChange={value=>patch(id,value)}/>
    </fieldset>;
  };
  const linkedObject=(reference:MarketObject|undefined)=>reference
    ? <button type="button" className="pm-view-link pm-setup-reference" onClick={()=>onOpenSource(reference)}>
        <span>{reference.name}<small>{ontology?.objectTypes.find(type=>type.id===reference.type)?.name} · {reference.timeframe}</small></span>
        <span aria-hidden="true">↗</span>
      </button>
    : null;
  const nameInput=<input aria-label="Setup name" value={draft.name} placeholder="Setup" onChange={event=>setDraft({...draft,name:event.target.value})}/>;
  const sidebar=<>
    {!inline&&<div className="pm-information-heading">{nameInput}</div>}
    <div className="pm-object-information-fields pm-setup-sidebar">
      <div className="pm-timeframes pm-information-timeframes" aria-label="Setup timeframe">{ontology?.timeframes.map(frame=><button key={frame} type="button" aria-pressed={draft.timeframe===frame} onClick={()=>setDraft({...draft,timeframe:frame})}>{({WEEKLY:'1W',DAILY:'1D',HOURLY:'1H'} as Record<string,string>)[frame]||frame}</button>)}</div>
      <div className="pm-information-coordinates">
        {inline&&<label>Name{nameInput}</label>}
        <label>1. Side *<select required aria-label="Setup side" value={hasSide?String(props.direction):''}
          onChange={event=>patch('direction',event.target.value)}>
          <option value="">Choose side</option>
          <option value="Long">Long</option>
          <option value="Short">Short</option>
        </select></label>
        <label>Chart time<input type="datetime-local" value={draft.chartTime?.slice(0,16)||''}
          onChange={event=>setDraft({...draft,chartTime:event.target.value||null})}/></label>
        {selectedStrategy&&<dl className="pm-information-values"><div><dt>Linked Strategy</dt>
          <dd>{selectedStrategy.name}</dd>
          <dd className="pm-view-muted">{[playbook?.version||selectedStrategy.properties.strategyVersion,variant?.name||selectedStrategy.properties.variantId].filter(Boolean).join(' · ')}</dd>
        </div></dl>}
        <label>Status<select value={draft.status} onChange={event=>changeStatus(event.target.value)}>{definition?.lifecycleStates.map(state=><option key={state}>{state}</option>)}</select></label>
        <ProjectedMoveSwitch checked={!!draft.hypothetical} onChange={hypothetical=>setDraft(previous=>({...previous,hypothetical}))}/>
      </div>
    </div>
  </>;
  const resetButton=<button type="button" className="pm-icon pm-object-reset" title="Reset setup" aria-label="Reset setup" onClick={reset} disabled={busy||saving}>
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M3 6a5 5 0 1 1 .8 6M3 2v4h4"/></svg>
  </button>;
  const applyButton=<button type="button" className="pm-icon pm-object-add" aria-label="Apply setup" title="Apply setup" disabled={busy||saving||!hasSide} onClick={()=>void submit()}>
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7"/></svg>
  </button>;
  const closeButton=<button type="button" className="pm-icon pm-object-close" title="Close setup" aria-label="Close setup" onClick={onClose}>×</button>;
  const heading=inline?null:<header className="pm-editor-heading pm-object-form-heading">
    <small className="pm-object-definition">Decision</small>
    <div className="pm-object-header-actions">{resetButton}{applyButton}{closeButton}</div>
  </header>;
  const actions=<div className="pm-editor-actions pm-setup-actions">
      {(linkedStrategy||props.strategyId)&&<button type="button" className="pm-button" disabled={busy||saving||!tradeReady} title={tradeReady?undefined:'Link a Strategy on the canvas and complete the instrument and execution details.'} onClick={()=>void submit(true)}>Apply &amp; Open Trade</button>}
      <button type="button" className="pm-button pm-blue" disabled={busy||saving||!hasSide} title={hasSide?undefined:'Choose Long or Short to save the Setup.'} onClick={()=>void submit()}>{busy?'Applying…':draft.id?'Update Setup':'Add to Canvas'}</button>
    </div>;
  return <ObjectWorkbenchLayout sidebar={sidebar} heading={heading} label="Setup">
    {inline&&actionsHost&&createPortal(<>{resetButton}{applyButton}</>,actionsHost)}
    <div className="pm-continuous-dimensions">
      <section className="pm-continuous-dimension pm-setup-hypothesis"><label className="pm-note pm-object-flow-note">Hypothesis<textarea rows={2} value={setupCondition(props.hypothesis,graph,ontology)}
        onChange={event=>patch('hypothesis',event.target.value?{op:'manual',text:event.target.value}:'')}/></label></section>
      <section className="pm-continuous-dimension pm-setup-row">
        <fieldset className="pm-property"><legend>Trigger</legend>
          <select aria-label="Trigger object" value={triggerId} onChange={event=>{
            setTriggerChoice(event.target.value);
            patch('triggerInteraction','');
          }}>
            <option value="">Choose trigger</option>
            {references.map(reference=><option key={reference.id} value={reference.id}>{reference.name} · {reference.timeframe}</option>)}
          </select>
          {linkedObject(trigger)}
          {trigger?.type==='zone'?field('triggerInteraction'):triggerText&&<p className="pm-setup-invalidation">{triggerText}</p>}
        </fieldset>
        <fieldset className="pm-property"><legend>Invalidation</legend>
          <select aria-label="Invalidation object" value={invalidationId} onChange={event=>setInvalidationChoice(event.target.value)}>
            <option value="">Same as Trigger</option>
            {references.filter(reference=>reference.id!==triggerId||reference.id===invalidationId)
              .map(reference=><option key={reference.id} value={reference.id}>{reference.name} · {reference.timeframe}</option>)}
          </select>
          {linkedObject(invalidationSource)}
          {invalidation&&<p className="pm-setup-invalidation">{invalidation}</p>}
        </fieldset>
        <fieldset className="pm-property"><legend>Objective</legend>
          <select aria-label="Objective" value={manualObjective?'price':objectiveId} onChange={event=>{
            const value=event.target.value;
            setManualObjective(value==='price');
            setObjectiveId(value==='price'?'':value);
            if(value!=='price')patch('objectivePrice','');
          }}>
            <option value="">No objective</option>
            <option value="price">Enter a target price</option>
            {zones.map(zone=><option key={zone.id} value={zone.id}>{zone.name} · {zone.timeframe}</option>)}
          </select>
          {manualObjective&&field('objectivePrice')}
          {props.objective&&<p>{String(props.objective)}</p>}
        </fieldset>
      </section>
    </div>
    {draft.id&&<details className="pm-playbook-section" onToggle={event=>{
      if(event.currentTarget.open)void operate({action:'evaluate_setup_path',objectId:draft.id}).then(result=>{
        if(result?.path)setPath(result.path.objects.filter(item=>item.id!==draft.id));
      });
    }}><summary>Linked decision path</summary>{path?.length?path.map(item=><p key={item.id}>{item.name} · {item.type}</p>):<p className="pm-view-muted">{path?'No linked objects.':'Reading the canvas path…'}</p>}</details>}
    <section className="pm-playbook-section" aria-label="Execution"><h4>Execution</h4>
      <div className={`pm-continuous-dimension pm-setup-row${isContract?' pm-setup-contract-row':''}`}>
        {field('underlyingAsset')}
        <fieldset className="pm-property"><legend>Instrument Type</legend>
          <select aria-label="Instrument Type" value={String(props.instrumentType||'')} onChange={event=>patch('instrumentType',event.target.value)}>
            <option value="">Choose instrument</option>
            {fields.find(item=>item.id==='instrumentType')?.options?.map(option=><option key={option}>{option}</option>)}
          </select>
        </fieldset>
        {field('spotPrice')}
        {isContract&&<fieldset className="pm-property"><legend>Contract expiry</legend>
          <input aria-label="Contract expiry" type="date" value={String(props.contractExpiry||'')} onChange={event=>patch('contractExpiry',event.target.value)}/>
        </fieldset>}
      </div>
      {isContract&&<div className="pm-continuous-dimension pm-setup-row">
        {isOption&&<>{field('strike')}{field('optionRight')}</>}{field('executionSide')}
      </div>}
      <div className="pm-continuous-dimension pm-setup-row">{['plannedEntry','plannedStop','plannedTarget'].map(field)}</div>
      <div className="pm-continuous-dimension pm-setup-row">{field('expiry')}</div>
      {actions}
    </section>
    {draft.notes&&<label className="pm-note pm-object-flow-note">Earlier notes<textarea rows={2} value={draft.notes} onChange={event=>setDraft({...draft,notes:event.target.value})}/></label>}
  </ObjectWorkbenchLayout>;
}
