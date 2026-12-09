import {useRef,useState} from 'react';
import {useMarketMap} from './MarketMapContext';
import type {MarketObject,ObjectDefinition} from './types';

/** Observed methods update the canvas draft, without leaving the object view. */
export default function ObjectQuickMethods({object,definition,onChoose,selectedMethod}: {object:MarketObject;definition?:ObjectDefinition;onChoose?:(id:string)=>void;selectedMethod?:string}) {
  const {graph,operate,busy,saving}=useMarketMap();
  const [activeId,setActiveId]=useState('');
  const [target,setTarget]=useState('');
  const [chartTime,setChartTime]=useState('');
  const [pending,setPending]=useState('');
  const [feedback,setFeedback]=useState('');
  const lock=useRef(false);
  const active=definition?.methods.find(method=>method.id===activeId);
  const protections=graph.relationships.filter(edge=>edge.type==='protects'&&[edge.sourceId,edge.targetId].includes(object.id));
  const linkedEvidence=graph.relationships.filter(edge=>edge.type==='supports'&&edge.targetId===object.id).map(edge=>edge.sourceId);
  const candidates=graph.objects.filter(item=>item.id!==object.id&&(active?.input==='strategy'?item.type==='strategy':active?.id==='removeEvidence'?linkedEvidence.includes(item.id):!['trade'].includes(item.type)));
  const apply=async(method:NonNullable<ObjectDefinition['methods']>[number],reference='')=>{
    if(lock.current||busy||saving||object.status==='Archived')return;
    lock.current=true;setPending(method.id);setFeedback('');
    try {
      const result=await operate({action:'method',objectId:object.id,method:method.id,
        eventTime:chartTime?new Date(chartTime).toISOString():new Date().toISOString(),
        ...(method.input==='protection'?{relationshipId:reference}:method.input?{relatedObjectIds:[reference]}:{})});
      if(result){setFeedback(`${method.label} applied · unsaved`);setActiveId('');setTarget('');}
      else setFeedback('Could not apply. Check the message and try again.');
    } finally {lock.current=false;setPending('');}
  };
  const choose=(method:NonNullable<ObjectDefinition['methods']>[number])=>{
    if(onChoose){onChoose(method.id);return;}
    if(method.input){setActiveId(previous=>previous===method.id?'':method.id);setTarget('');setFeedback('');}
    else void apply(method);
  };
  return <section className="pm-quick-methods" aria-label={`${object.name} methods`}>
    <div className="pm-quick-methods-title"><strong>Methods</strong><small>{object.status}</small></div>
    {!onChoose&&<label className="pm-method-time">Event time<div className="pm-chart-time-controls"><input type="datetime-local" aria-label="Method event time" value={chartTime} onChange={event=>setChartTime(event.target.value)} title="Leave empty to use the time you click the method"/><button type="button" className="pm-button" aria-pressed={!chartTime} onClick={()=>setChartTime('')}>Now</button></div></label>}
    <div className="pm-quick-method-list">{definition?.methods.map(method=><button key={method.id} type="button" className="pm-button" disabled={busy||saving||!!pending||object.status==='Archived'} aria-expanded={onChoose?selectedMethod===method.id:method.input?activeId===method.id:undefined} title={method.state?`${method.label} → ${method.state}`:method.label} onClick={()=>choose(method)}><span>{pending===method.id?'Applying…':method.label}</span>{!onChoose&&method.input&&<span aria-hidden="true">{activeId===method.id?'−':'+'}</span>}</button>)}</div>
    {active&&<div className="pm-quick-method-input"><label>{active.input==='protection'?'Protection relationship':active.input==='strategy'?'Strategy':'Related object'}<select aria-label={`${active.label} target`} value={target} onChange={event=>setTarget(event.target.value)}><option value="">Choose {active.input==='protection'?'protection':'object'}</option>{active.input==='protection'?protections.map(edge=><option key={edge.id} value={edge.id}>{graph.objects.find(item=>item.id===edge.sourceId)?.name} → {graph.objects.find(item=>item.id===edge.targetId)?.name}</option>):candidates.map(item=><option key={item.id} value={item.id}>{item.name} · {item.timeframe}</option>)}</select></label>{(active.input==='protection'?!protections.length:!candidates.length)&&<p>No eligible objects linked or available yet.</p>}<button type="button" className="pm-button pm-blue" disabled={!target||busy||saving||!!pending} onClick={()=>void apply(active,target)}>Apply {active.label.toLowerCase()}</button></div>}
    {!onChoose&&<p className="pm-quick-method-feedback" role="status">{feedback||'Changes reach Maya when you Save Market.'}</p>}
  </section>;
}
