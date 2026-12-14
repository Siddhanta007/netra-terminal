import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { useMarketMap } from './MarketMapContext';
import type { MarketObject } from './types';
import { canvasEndpoints, intersectsSelection, MAX_MAYA_CARDS, selectedCardTrace, selectionBounds, type CanvasPoint as Point, type CanvasRect } from './graphSelection';
import {objectSummary, setupInsight, traceSetup} from './canvasInsights';
import {useNetra} from '@/context/NetraContext';
import {useNetraUtils} from '@/hooks/useNetraUtils';
import {API_BASE} from '@/utils/constants';

type Props = {onScenarios:()=>void;objects:MarketObject[];focusObjectId?:string|null;highlightSetupId?:string|null;onView:(object:MarketObject)=>void;onOpen:(object:MarketObject)=>void;onInteract:(object:MarketObject)=>void;onDelete:(id:string)=>void};
type BackgroundDrag = { pointerId: number; start: Point } & (
  { kind: 'pan'; scroll: Point } | { kind: 'select'; origin: Point; additive: boolean; moved: boolean }
);
const CARD_WIDTH=172, CARD_HEIGHT=94;
const nodeHeight=(object?:MarketObject)=>object&&['strategy','setup'].includes(object.type)?110:CARD_HEIGHT;
const RAIL_SPACE=0;
const CANVAS_GUTTER=600, EDGE_PAN_ZONE=48;
const clamp=(value:number,min:number,max:number)=>Math.min(max,Math.max(min,value));

const canvasViewIconPaths = {
  minus: 'M4 8h8',
  plus: 'M4 8h8M8 4v8',
  fit: 'M6 2.5H3.5a1 1 0 0 0-1 1V6m7.5-3.5h2.5a1 1 0 0 1 1 1V6m0 4v2.5a1 1 0 0 1-1 1H10m-4 0H3.5a1 1 0 0 1-1-1V10',
  branches: 'M4 13V3m0 7h4a3 3 0 0 0 3-3V4m-2 1 2-2 2 2',
  keyboard: 'M3 4h10a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Zm1.5 3h.1m2.2 0h.1m2.2 0h.1m2.2 0h.1M5.5 9.5h5',
};

function CanvasViewIcon({name}: {name:keyof typeof canvasViewIconPaths}) {
  return <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={canvasViewIconPaths[name]}/>
  </svg>;
}

export default function MarketMapCanvas({objects,focusObjectId,highlightSetupId,onView,onOpen,onInteract,onDelete,onScenarios}:Props) {
  const {graph,saved,ontology,selectedId,select,operate,busy,saving,save,dirty,undo,redo,canUndo,canRedo,strategies,mayaFocus,setMayaFocus,positionTrace,setPositionTrace}=useMarketMap();
  const {activeSessionId,showToast}=useNetra();
  const {getAuthHeaders}=useNetraUtils();
  const marker=useId().replace(/:/g,'');
  const viewportRef=useRef<HTMLDivElement>(null);
  const [viewportSize,setViewportSize]=useState({width:0,height:360});
  const [zoom,setZoom]=useState(1);
  const nextCenter=useRef<Point|null>(null);
  const [dragging,setDragging]=useState<{id:string;point:Point}|null>(null);
  const drag=useRef<{id:string;start:Point;scroll:Point;origin:Point;point:Point;moved:boolean}|null>(null);
  const pointer=useRef<Point|null>(null);
  const edgePanFrame=useRef<number|null>(null);
  const skipClick=useRef(false);
  const lastDragAt=useRef(0);
  const [showShortcuts,setShowShortcuts]=useState(false);
  const backgroundDrag=useRef<BackgroundDrag|null>(null);
  const spacePressed=useRef(false);
  const [panning,setPanning]=useState(false);
  const [marquee,setMarquee]=useState<{bounds:CanvasRect;additive:boolean}|null>(null);
  const [sourceId,setSourceId]=useState<string|null>(null);
  const [targetId,setTargetId]=useState<string|null>(null);
  const [edgeId,setEdgeId]=useState<string|null>(null);
  const [connectionPoint,setConnectionPoint]=useState<Point|null>(null);
  const connector=useRef<{pointerId:number;moved:boolean}|null>(null);
  const [linkName,setLinkName]=useState('');
  const [linkChoices,setLinkChoices]=useState<Array<{type:string;label:string;priority?:string|null}>>([]);
  const [loadingChoices,setLoadingChoices]=useState(false);
  const [choiceMessage,setChoiceMessage]=useState('');
  const connectionMenuRef=useRef<HTMLDivElement>(null);
  const [menuPosition,setMenuPosition]=useState({left:8,top:8});
  const choosing=useRef(false);
  useLayoutEffect(()=>{
    const viewport=viewportRef.current,surface=viewport?.closest<HTMLElement>('.pm-canvas-surface');
    if(!viewport||!surface)return;
    const measure=()=>{
      const height=Math.max(1,Math.floor(surface.clientHeight)),width=surface.clientWidth;
      setViewportSize(previous=>previous.width===width&&previous.height===height?previous:{width,height});
    };
    measure();
    const observer=new ResizeObserver(measure);
    observer.observe(surface);
    window.addEventListener('resize',measure);
    return()=>{observer.disconnect();window.removeEventListener('resize',measure);};
  },[]);
  // Default placement stays in world coordinates while zooming.
  const columns=Math.max(1,Math.floor((viewportSize.width-40+36)/(CARD_WIDTH+36)));
  const points=Object.fromEntries(graph.objects.map((object,index)=>[object.id,dragging?.id===object.id?dragging.point:graph.layout?.nodes[object.id]||{x:20+(index%columns)*(CARD_WIDTH+36),y:20+Math.floor(index/columns)*(110+50)}])) as Record<string,Point>;
  const visibleIds=new Set(objects.map(object=>object.id));
  const relationships=graph.relationships.filter(edge=>visibleIds.has(edge.sourceId)&&visibleIds.has(edge.targetId));
  const tracedSetup=highlightSetupId||graph.objects.find(object=>object.id===selectedId&&object.type==='setup')?.id;
  const selectedCards=mayaFocus?.kind==='cards'?mayaFocus.ids:[];
  const cardsInBounds=(bounds:CanvasRect,additive:boolean)=>[...new Set([
    ...(additive?selectedCards:[]),
    ...objects.filter(object=>intersectsSelection(bounds,{...points[object.id],width:CARD_WIDTH,height:nodeHeight(object)})).map(object=>object.id),
  ])];
  const marqueeCards=marquee?cardsInBounds(marquee.bounds,marquee.additive).slice(0,MAX_MAYA_CARDS):null;
  const canvasSelection=new Set(marqueeCards??selectedCards);
  const attachedTrace = useMemo(() => {
    if (mayaFocus?.kind === 'setup') return traceSetup(saved, mayaFocus.id);
    // Keep draft card selection visible while showing the links Maya can read.
    return mayaFocus?.kind === 'cards' ? selectedCardTrace(saved, mayaFocus.ids) : null;
  }, [saved, mayaFocus]);
  const trace=marqueeCards ? selectedCardTrace(saved,marqueeCards)
    : positionTrace || attachedTrace || (tracedSetup ? traceSetup(graph,tracedSetup) : null);
  const positionEvents = useMemo(() => positionTrace
    ? graph.objects.filter(object => positionTrace.objects.has(object.id))
      .flatMap(object => (object.events ?? []).map(event => ({ event, object })))
      .sort((left, right) => Date.parse(left.event.eventTime) - Date.parse(right.event.eventTime))
    : [], [graph.objects, positionTrace]);
  const editingEdge=graph.relationships.find(edge=>edge.id===edgeId);
  const source=graph.objects.find(object=>object.id===(editingEdge?.sourceId||sourceId));
  const target=graph.objects.find(object=>object.id===(editingEdge?.targetId||targetId));
  // The viewport clips the drawing, not the page. Leave drawing room beyond
  // every node, including filtered ones, so panning does not move the bounds.
  const width=Math.max(viewportSize.width*2/zoom,...graph.objects.map(object=>points[object.id].x+CARD_WIDTH+CANVAS_GUTTER));
  const height=Math.max(viewportSize.height*2/zoom,...graph.objects.map(object=>points[object.id].y+nodeHeight(object)+CANVAS_GUTTER));
  const worldPoint=(event:{clientX:number;clientY:number})=>{
    const viewport=viewportRef.current!,rect=viewport.getBoundingClientRect();
    return{x:(event.clientX-rect.left+viewport.scrollLeft)/zoom,y:(event.clientY-rect.top+viewport.scrollTop-RAIL_SPACE)/zoom};
  };
  const updateMarquee=()=>{
    const state=backgroundDrag.current,position=pointer.current;
    if(state?.kind!=='select'||!state.moved||!position)return;
    setMarquee({bounds:selectionBounds(state.origin,worldPoint({clientX:position.x,clientY:position.y})),additive:state.additive});
  };
  const stopEdgePan=()=>{
    if(edgePanFrame.current!==null)cancelAnimationFrame(edgePanFrame.current);
    edgePanFrame.current=null;pointer.current=null;
  };
  useEffect(()=>()=>{if(edgePanFrame.current!==null)cancelAnimationFrame(edgePanFrame.current);},[]);
  const updateDraggedPoint=()=>{
    const state=drag.current,position=pointer.current,viewport=viewportRef.current;
    if(!state||!state.moved||!position||!viewport)return;
    const dx=(position.x-state.start.x+viewport.scrollLeft-state.scroll.x)/zoom;
    const dy=(position.y-state.start.y+viewport.scrollTop-state.scroll.y)/zoom;
    state.point={x:clamp(state.origin.x+dx,0,50000),y:clamp(state.origin.y+dy,0,50000)};
    setDragging({id:state.id,point:state.point});
  };
  const startEdgePan=()=>{
    if(edgePanFrame.current!==null)return;
    let previousTime=0;
    const tick=(time:number)=>{
      const viewport=viewportRef.current,position=pointer.current;
      const selection=backgroundDrag.current;
      const selecting=selection?.kind==='select'&&selection.moved;
      if(!viewport||!position||(!drag.current&&!connector.current&&!selecting)){edgePanFrame.current=null;return;}
      if(drag.current?.moved||connector.current?.moved||selecting){
        const rect=viewport.getBoundingClientRect();
        const velocity=(coordinate:number,start:number,size:number)=>coordinate<start+EDGE_PAN_ZONE
          ?-Math.min(1,(start+EDGE_PAN_ZONE-coordinate)/EDGE_PAN_ZONE)
          :coordinate>start+size-EDGE_PAN_ZONE?Math.min(1,(coordinate-start-size+EDGE_PAN_ZONE)/EDGE_PAN_ZONE):0;
        const elapsed=previousTime?Math.min(time-previousTime,32):16;
        const x=viewport.scrollLeft,y=viewport.scrollTop;
        viewport.scrollLeft+=velocity(position.x,rect.left,viewport.clientWidth)*elapsed*.6;
        viewport.scrollTop+=velocity(position.y,rect.top,viewport.clientHeight)*elapsed*.6;
        if(x!==viewport.scrollLeft||y!==viewport.scrollTop){
          updateDraggedPoint();
          updateMarquee();
          if(connector.current)setConnectionPoint(worldPoint({clientX:position.x,clientY:position.y}));
        }
      }
      previousTime=time;edgePanFrame.current=requestAnimationFrame(tick);
    };
    edgePanFrame.current=requestAnimationFrame(tick);
  };
  useLayoutEffect(()=>{
    const viewport=viewportRef.current,center=nextCenter.current;
    if(viewport&&center){viewport.scrollLeft=center.x*zoom-viewport.clientWidth/2;viewport.scrollTop=center.y*zoom-(viewport.clientHeight-RAIL_SPACE)/2;nextCenter.current=null;}
  },[zoom]);
  useLayoutEffect(()=>{
    const viewport=viewportRef.current,point=focusObjectId?points[focusObjectId]:null;
    if(viewport&&point){viewport.scrollLeft=Math.max(0,point.x*zoom-24);viewport.scrollTop=Math.max(0,point.y*zoom-24);}
  },[focusObjectId]);
  const changeZoom=(value:number,center?:Point)=>{
    const viewport=viewportRef.current;if(!viewport)return;
    const next=clamp(value,.35,1.6);
    const point=center||{x:(viewport.scrollLeft+viewport.clientWidth/2)/zoom,y:(viewport.scrollTop+(viewport.clientHeight-RAIL_SPACE)/2)/zoom};
    if(next===zoom){viewport.scrollLeft=point.x*next-viewport.clientWidth/2;viewport.scrollTop=point.y*next-(viewport.clientHeight-RAIL_SPACE)/2;}
    else{nextCenter.current=point;setZoom(next);}
  };
  const fitObjects=(fitting: MarketObject[])=>{
    if(!fitting.length){changeZoom(1,{x:viewportSize.width/2,y:viewportSize.height/2});return;}
    const minX=Math.min(...fitting.map(object=>points[object.id].x)),minY=Math.min(...fitting.map(object=>points[object.id].y));
    const maxX=Math.max(...fitting.map(object=>points[object.id].x+CARD_WIDTH)),maxY=Math.max(...fitting.map(object=>points[object.id].y+nodeHeight(object)));
    changeZoom(Math.min(1,(viewportSize.width-64)/(maxX-minX),(viewportSize.height-RAIL_SPACE-64)/(maxY-minY)),{x:(minX+maxX)/2,y:(minY+maxY)/2});
  };
  const fitAll=()=>fitObjects(objects);
  const cancelConnection=()=>{connector.current=null;stopEdgePan();setSourceId(null);setTargetId(null);setEdgeId(null);setConnectionPoint(null);setLinkName('');setLinkChoices([]);setChoiceMessage('');};
  const focusCanvas=()=>viewportRef.current?.focus({preventScroll:true});
  const duplicateCard=async(object:MarketObject)=>{
    if(busy||saving||source)return;
    if(object.type==='trade'){
      showToast('Create a new Position from a Setup to start a separate ledger record.','error');
      return;
    }
    const origin=points[object.id],height=nodeHeight(object);
    const stepX=CARD_WIDTH+24,stepY=height+24;
    const candidates=[{x:origin.x+stepX,y:origin.y},{x:origin.x,y:origin.y+stepY},
      {x:origin.x-stepX,y:origin.y},{x:origin.x,y:origin.y-stepY}];
    const destination=candidates.find(point=>point.x>=0&&point.x<=50000&&point.y>=0&&point.y<=50000
      &&graph.objects.every(item=>!intersectsSelection({...point,width:CARD_WIDTH,height},
        {...points[item.id],width:CARD_WIDTH,height:nodeHeight(item)})))
      ??{x:origin.x+(origin.x>49976?-24:24),y:origin.y+(origin.y>49976?-24:24)};
    const result=await operate({action:'duplicate',objectId:object.id,...destination});
    if(!result?.objectId)return;
    select(result.objectId);
    focusCanvas();
    const viewport=viewportRef.current;
    if(!viewport)return;
    const left=destination.x*zoom,top=destination.y*zoom;
    if(left<viewport.scrollLeft||(destination.x+CARD_WIDTH)*zoom>viewport.scrollLeft+viewport.clientWidth)
      viewport.scrollLeft=Math.max(0,left-24);
    if(top<viewport.scrollTop||(destination.y+height)*zoom>viewport.scrollTop+viewport.clientHeight)
      viewport.scrollTop=Math.max(0,top-24);
  };
  const commitSelectedCards=(ids:string[])=>{
    if(ids.length>MAX_MAYA_CARDS)showToast(`Maya can use up to ${MAX_MAYA_CARDS} selected cards.`, 'error');
    setPositionTrace(null);
    setMayaFocus(ids.length?{kind:'cards',ids:ids.slice(0,MAX_MAYA_CARDS)}:null);
  };
  const toggleCard=(id:string)=>{
    if(source)cancelConnection();
    select(null);
    commitSelectedCards(selectedCards.includes(id)?selectedCards.filter(cardId=>cardId!==id):[...selectedCards,id]);
  };
  const chooseObject=(object:MarketObject,modified:boolean)=>{
    if(skipClick.current){skipClick.current=false;return;}
    if(modified){toggleCard(object.id);}
    else if(source&&!editingEdge&&source.id!==object.id){setTargetId(object.id);}
    else select(object.id);
  };
  const startBackgroundDrag=(event:PointerEvent<HTMLDivElement>)=>{
    if((event.button!==0&&event.button!==1)||backgroundDrag.current||drag.current||connector.current)return;
    if((event.target as Element).closest('.pm-canvas-node,.pm-canvas-edge'))return;
    event.preventDefault();
    focusCanvas();
    select(null);
    cancelConnection();
    const {pointerId,currentTarget:viewport,clientX,clientY}=event;
    const start={x:clientX,y:clientY};
    const panning=event.button===1||event.pointerType==='touch'||spacePressed.current;
    backgroundDrag.current=panning
      ?{pointerId,start,kind:'pan',scroll:{x:viewport.scrollLeft,y:viewport.scrollTop}}
      :{pointerId,start,kind:'select',origin:worldPoint(event),additive:event.metaKey||event.ctrlKey||event.shiftKey,moved:false};
    viewport.setPointerCapture(pointerId);
    setPanning(panning);
  };
  const moveBackgroundDrag=(event:PointerEvent<HTMLDivElement>)=>{
    const state=backgroundDrag.current;
    if(!state||state.pointerId!==event.pointerId)return;
    const dx=event.clientX-state.start.x,dy=event.clientY-state.start.y;
    if(state.kind==='pan'){
      event.currentTarget.scrollLeft=state.scroll.x-dx;
      event.currentTarget.scrollTop=state.scroll.y-dy;
      return;
    }
    if(!state.moved&&Math.hypot(dx,dy)<4)return;
    state.moved=true;
    pointer.current={x:event.clientX,y:event.clientY};
    updateMarquee();
    startEdgePan();
  };
  const cancelBackgroundDrag=()=>{
    const state=backgroundDrag.current;
    if(!state)return;
    backgroundDrag.current=null;
    stopEdgePan();
    setMarquee(null);
    setPanning(false);
    const viewport=viewportRef.current;
    if(viewport?.hasPointerCapture(state.pointerId))viewport.releasePointerCapture(state.pointerId);
  };
  const finishBackgroundDrag=(event:PointerEvent<HTMLDivElement>)=>{
    const state=backgroundDrag.current;
    if(!state||state.pointerId!==event.pointerId)return;
    if(state.kind==='select'){
      if(state.moved)commitSelectedCards(cardsInBounds(selectionBounds(state.origin,worldPoint(event)),state.additive));
      else if(!state.additive&&mayaFocus?.kind==='cards')setMayaFocus(null);
    }
    cancelBackgroundDrag();
  };
  const startDrag=(event:PointerEvent<HTMLButtonElement>,object:MarketObject)=>{
    if(event.button===0)skipClick.current=false;
    if(event.button!==0||event.metaKey||event.ctrlKey||busy||saving||source||backgroundDrag.current)return;
    event.currentTarget.setPointerCapture(event.pointerId);
    select(object.id);
    const point=points[object.id];
    const viewport=viewportRef.current!;
    drag.current={id:object.id,start:{x:event.clientX,y:event.clientY},scroll:{x:viewport.scrollLeft,y:viewport.scrollTop},origin:point,point,moved:false};
    pointer.current={x:event.clientX,y:event.clientY};startEdgePan();
  };
  const moveDrag=(event:PointerEvent<HTMLButtonElement>)=>{
    const state=drag.current;if(!state)return;
    const dx=(event.clientX-state.start.x)/zoom,dy=(event.clientY-state.start.y)/zoom;
    if(Math.abs(dx)+Math.abs(dy)>4)state.moved=true;
    pointer.current={x:event.clientX,y:event.clientY};updateDraggedPoint();
  };
  const finishDrag=async(event:PointerEvent<HTMLButtonElement>)=>{
    const state=drag.current;if(!state)return;drag.current=null;stopEdgePan();
    if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);
    if(state.moved){skipClick.current=true;lastDragAt.current=Date.now();await operate({action:'move',objectId:state.id,...state.point});}
    setDragging(null);
  };
  const beginConnection=(event:PointerEvent<HTMLButtonElement>,object:MarketObject)=>{
    if(event.button!==0||busy||saving||object.type==='trade')return;
    event.stopPropagation();cancelConnection();setSourceId(object.id);select(object.id);
    event.currentTarget.setPointerCapture(event.pointerId);connector.current={pointerId:event.pointerId,moved:false};setConnectionPoint(worldPoint(event));
    pointer.current={x:event.clientX,y:event.clientY};startEdgePan();
  };
  const moveConnection=(event:PointerEvent<HTMLButtonElement>)=>{
    if(!connector.current)return;connector.current.moved=true;pointer.current={x:event.clientX,y:event.clientY};setConnectionPoint(worldPoint(event));
  };
  const finishConnection=(event:PointerEvent<HTMLButtonElement>)=>{
    const state=connector.current;if(!state)return;connector.current=null;stopEdgePan();
    if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);
    if(state.moved){const element=document.elementFromPoint(event.clientX,event.clientY)?.closest<HTMLElement>('[data-canvas-object]');const id=element?.dataset.canvasObject;if(id&&id!==sourceId)setTargetId(id);else cancelConnection();}
    setConnectionPoint(null);
  };
  useEffect(()=>{
    if(edgeId&&!graph.relationships.some(edge=>edge.id===edgeId))cancelConnection();
    else if(sourceId&&!graph.objects.some(object=>object.id===sourceId))cancelConnection();
  },[graph,edgeId,sourceId]);
  useEffect(()=>{
    setLinkChoices([]);setChoiceMessage('');
    if(!source||!target||!activeSessionId){setLoadingChoices(false);return;}
    const controller=new AbortController();
    setLoadingChoices(true);
    void fetch(`${API_BASE}/api/logs/${encodeURIComponent(activeSessionId)}/market-map/relationship-options`,{
      method:'POST',headers:getAuthHeaders({'Content-Type':'application/json'}),signal:controller.signal,
      body:JSON.stringify({graph,sourceId:source.id,targetId:target.id,relationshipId:editingEdge?.id}),
    }).then(async response=>{const data=await response.json();if(!response.ok)throw new Error(typeof data.detail==='string'?data.detail:'Could not load relationships.');return data;})
      .then(data=>{if(!controller.signal.aborted){setLinkChoices(data.choices);setChoiceMessage(data.reason||'');}})
      .catch(error=>{if(!controller.signal.aborted)setChoiceMessage(error.message);})
      .finally(()=>{if(!controller.signal.aborted)setLoadingChoices(false);});
    return()=>controller.abort();
  },[graph,source?.id,target?.id,editingEdge?.id,activeSessionId,getAuthHeaders]);
  const positionConnectionMenu=()=>{
    const menu=connectionMenuRef.current,viewport=viewportRef.current;
    if(!menu||!viewport||!source||!target)return;
    const a=points[source.id],b=points[target.id];
    const left=clamp((b.x+(b.x>=a.x?0:CARD_WIDTH))*zoom-viewport.scrollLeft-menu.offsetWidth/2,8,Math.max(8,viewport.clientWidth-menu.offsetWidth-8));
    const top=clamp((b.y+nodeHeight(target))*zoom-viewport.scrollTop+8,8,Math.max(8,viewport.clientHeight-menu.offsetHeight-8));
    setMenuPosition(previous=>previous.left===left&&previous.top===top?previous:{left,top});
  };
  useLayoutEffect(positionConnectionMenu,[source?.id,target?.id,linkChoices,choiceMessage,loadingChoices,zoom,viewportSize]);
  const chooseRelationship=async(choice:{type:string;priority?:string|null})=>{
    if(!source||!target||choosing.current||busy||saving)return;
    choosing.current=true;
    try{
      const operation=editingEdge?{action:'update_link',relationshipId:editingEdge.id,type:choice.type,priority:choice.priority,name:linkName}:{action:'link',relationship:{type:choice.type,sourceId:source.id,targetId:target.id,priority:choice.priority,name:linkName}};
      if(await operate(operation)){
        cancelConnection();
        if(!editingEdge&&choice.type==='forms_trade')onOpen(target);
        else focusCanvas();
      }
    }finally{choosing.current=false;}
  };
  const keyboard=(event:KeyboardEvent<HTMLDivElement>)=>{
    const element=event.target as Element;
    if(element.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"])'))return;
    const key=event.key.toLowerCase(),modifier=event.metaKey||event.ctrlKey;
    if(event.key==='Escape'){
      event.preventDefault();
      if(backgroundDrag.current)cancelBackgroundDrag();
      else if(source)cancelConnection();
      else {select(null);setMayaFocus(null);setPositionTrace(null);}
      setShowShortcuts(false);focusCanvas();return;
    }
    if(backgroundDrag.current)return;
    if(event.code==='Space'&&element===viewportRef.current&&!modifier){event.preventDefault();spacePressed.current=true;return;}
    if(event.code==='Space'&&modifier&&element.matches('.pm-canvas-node-handle')){
      const id=element.closest<HTMLElement>('[data-canvas-object]')?.dataset.canvasObject;
      if(id){event.preventDefault();if(!event.repeat)toggleCard(id);}
      return;
    }
    if(modifier&&key==='s'){event.preventDefault();if(dirty&&!busy&&!saving)void save();return;}
    if(modifier&&(key==='z'||key==='y')){
      event.preventDefault();if(busy||saving)return;
      if(key==='y'||event.shiftKey)redo();else undo();return;
    }
    // Leave action buttons and relationship form controls to native keyboard behaviour.
    if(element.closest('button')&&!element.closest('.pm-canvas-node-handle'))return;
    if(!element.closest('.pm-market-canvas'))return;
    const focusedId=element.closest<HTMLElement>('[data-canvas-object]')?.dataset.canvasObject;
    const object=objects.find(item=>item.id===(focusedId||selectedId));
    if(key==='d'&&object&&!event.altKey&&!event.shiftKey){
      event.preventDefault();if(!event.repeat)void duplicateCard(object);return;
    }
    if(modifier)return;
    if(key==='?'||(key==='/'&&event.shiftKey)){event.preventDefault();setShowShortcuts(previous=>!previous);return;}
    if(key==='+'||key==='='){event.preventDefault();changeZoom(zoom+.1);return;}
    if(key==='-'){event.preventDefault();changeZoom(zoom-.1);return;}
    if(key==='0'){event.preventDefault();changeZoom(1);return;}
    if(key==='f'){event.preventDefault();fitAll();return;}
    if(event.key==='Backspace'||event.key==='Delete'){
      event.preventDefault();if(busy||saving)return;
      if(editingEdge)void operate({action:'unlink',relationshipId:editingEdge.id}).then(result=>{if(result){cancelConnection();focusCanvas();}});
      else if(object)onDelete(object.id);
      return;
    }
    if(event.key==='Enter'||event.key==='F2'){
      if(object&&!source){event.preventDefault();if(event.key==='F2')onOpen(object);else onView(object);}return;
    }
    if(key==='r'&&object){event.preventDefault();if(!busy&&!saving)onInteract(object);return;}
    if(key==='c'&&object&&object.type!=='trade'){event.preventDefault();cancelConnection();setSourceId(object.id);select(object.id);return;}
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)){
      event.preventDefault();if(busy||saving)return;
      if(!object){
        const first=objects[0];if(first){select(first.id);viewportRef.current?.querySelector<HTMLButtonElement>('.pm-canvas-node-handle')?.focus();}
        return;
      }
      const point=points[object.id],step=event.shiftKey?40:event.altKey?1:10;
      void operate({action:'move',objectId:object.id,x:clamp(point.x+(event.key==='ArrowRight'?step:event.key==='ArrowLeft'?-step:0),0,50000),y:clamp(point.y+(event.key==='ArrowDown'?step:event.key==='ArrowUp'?-step:0),0,50000)});
    }
  };
  return <div className="pm-canvas-frame" onKeyDown={keyboard}>
    <div className={`pm-market-canvas${panning?' is-panning':''}${marquee?' is-selecting':''}`} ref={viewportRef} style={{height:viewportSize.height,paddingTop:RAIL_SPACE,backgroundSize:`${42*zoom}px ${42*zoom}px`}} role="region" aria-label="Market object canvas" tabIndex={0}
      onScroll={()=>{positionConnectionMenu();updateDraggedPoint();updateMarquee();}}
      onKeyUp={event=>{if(event.code==='Space')spacePressed.current=false;}}
      onBlur={()=>{spacePressed.current=false;}}
      onPointerDown={startBackgroundDrag} onPointerMove={moveBackgroundDrag} onPointerUp={finishBackgroundDrag}
      onPointerCancel={event=>{if(backgroundDrag.current?.pointerId===event.pointerId)cancelBackgroundDrag();}}
      onLostPointerCapture={event=>{if(backgroundDrag.current?.pointerId===event.pointerId)cancelBackgroundDrag();}}>
      <div className="pm-canvas-space" style={{width:width*zoom,height:height*zoom,minWidth:'100%'}}>
      <div className="pm-canvas-world" style={{width,height,transform:`scale(${zoom})`,transformOrigin:'0 0','--pm-node-width':`${CARD_WIDTH}px`,'--pm-node-height':`${CARD_HEIGHT}px`} as CSSProperties}>
        <svg className="pm-canvas-edges" width="100%" height="100%" aria-label="Object relationships">
          <defs><marker id={marker} markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 Z"/></marker></defs>
          {relationships.map(edge=>{
            const [from,to]=canvasEndpoints(edge);
            const a=points[from],b=points[to],right=b.x>=a.x;
            const x1=a.x+(right?CARD_WIDTH:0),x2=b.x+(right?0:CARD_WIDTH),y1=a.y+nodeHeight(graph.objects.find(object=>object.id===from))/2,y2=b.y+nodeHeight(graph.objects.find(object=>object.id===to))/2,bend=Math.max(44,Math.abs(x2-x1)/2),sign=right?1:-1;
            const d=`M${x1},${y1} C${x1+sign*bend},${y1} ${x2-sign*bend},${y2} ${x2},${y2}`;
            const label=edge.name||(edge.type==='uses_strategy'?'Applies strategy':ontology?.relationshipTypes.find(type=>type.id===edge.type)?.label)||edge.type;
            const open=()=>{cancelConnection();setEdgeId(edge.id);setLinkName(edge.name||'');};
            return <g key={edge.id} className={`pm-canvas-edge${edge.status==='Failed'?' is-failed':''}${edgeId===edge.id?' is-selected':''}${trace?.edges.has(edge.id)?' is-evidence-path':trace&&!source?' is-outside-path':''}`} role="button" tabIndex={0} aria-label={`Edit relationship: ${label}`} onClick={event=>{event.stopPropagation();open();}} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();open();}}}>
              <path className="pm-edge-hit" d={d}/><path d={d} markerEnd={`url(#${marker})`}/><text x={(x1+x2)/2} y={(y1+y2)/2-8} textAnchor="middle">{label}{edge.priority?` · ${edge.priority}`:''}{edge.status==='Failed'?' · Failed':''}</text>
            </g>;
          })}
          {source&&connectionPoint&&<path className="pm-edge-pending" d={`M${points[source.id].x+CARD_WIDTH},${points[source.id].y+nodeHeight(source)/2} L${connectionPoint.x},${connectionPoint.y}`}/>}
        </svg>
        {objects.map(object=>{
          const definition=ontology?.objectTypes.find(type=>type.id===object.type),point=points[object.id];
          const isStrategy=object.type==='strategy';
          const library=isStrategy?strategies.find(item=>item.id===object.properties.strategyId
            && (!object.properties.strategyVersion || item.version===object.properties.strategyVersion)):undefined;
          const variant=library?.variants.find(item=>item.id===object.properties.variantId);
          const variantLabel=variant?.name || String(object.properties.variantId || '');
          const linkedSetups=isStrategy?new Set(graph.relationships.filter(edge=>edge.type==='uses_strategy'
            && edge.targetId===object.id && edge.status!=='Inactive').map(edge=>edge.sourceId)).size:0;
          const insight=object.type==='setup'?setupInsight(object,graph,ontology):null;
          const summary=objectSummary(object,graph,ontology);
          const detail=insight ? [object.properties.direction,insight.message].filter(Boolean).join(' · ') : summary;
          const warning=insight?.review || (object.reviewRequired ? 'Review required' : summary.includes('Protection failed') ? 'Protection failed' : '');
          return <article key={object.id} data-canvas-object={object.id} className={`pm-canvas-node${object.hypothetical?' is-hypothesis':''}${selectedId===object.id?' is-selected':''}${canvasSelection.has(object.id)?' is-maya-selected':''}${source?.id===object.id?' is-connecting':''}${trace?.objects.has(object.id)?' is-evidence-path':trace&&!source?' is-outside-path':''}`} data-review={warning ? true : undefined} data-market-object={object.type} style={{left:point.x,top:point.y,'--pm-blue':definition?.colour,'--pm-node-height':`${nodeHeight(object)}px`} as CSSProperties}>
            <button className="pm-canvas-node-handle" type="button" onPointerDown={event=>startDrag(event,object)} onPointerMove={moveDrag} onPointerUp={event=>void finishDrag(event)} onPointerCancel={()=>{drag.current=null;stopEdgePan();setDragging(null);}} onClick={event=>chooseObject(object,event.metaKey||event.ctrlKey)} onDoubleClick={event=>{if(!event.metaKey&&!event.ctrlKey&&!source&&Date.now()-lastDragAt.current>350){select(object.id);onView(object);}}} title={`${object.name} · ⌘/Ctrl-click to add to Maya selection`} aria-label={`${object.name} — double-click or Enter to view`} aria-pressed={selectedId===object.id||canvasSelection.has(object.id)}>
              <small>{definition?.name||object.type} · {object.timeframe}<span className="pm-node-id">{isStrategy ? String(object.properties.strategyId || object.id) : object.id}</span></small>
              <strong>{object.name}</strong>
              {isStrategy ? variantLabel && <span className="pm-node-strategy-variant" title={variantLabel}>
                {variant && <span>{variant.id}</span>}<span>{variantLabel}</span>
              </span> : detail && <span className="pm-node-premise" title={detail}>{detail}</span>}
            </button>
            <button type="button" className="pm-canvas-port" aria-label={`Connect ${object.name}`} title="Drag to another object to connect" disabled={busy||saving||object.type==='trade'} onPointerDown={event=>beginConnection(event,object)} onPointerMove={moveConnection} onPointerUp={finishConnection} onPointerCancel={cancelConnection} onClick={event=>{if(event.detail===0&&object.type!=='trade'){cancelConnection();setSourceId(object.id);select(object.id);}}}/>
            <div className="pm-canvas-node-bottom"><span title={warning||(linkedSetups?object.status:undefined)}>{warning?'Review':object.hypothetical?'Hypothesis':linkedSetups?`${linkedSetups} linked ${linkedSetups===1?'setup':'setups'}`:object.status}</span><div><button type="button" title="Open object" aria-label={`Open ${object.name}`} onClick={()=>onView(object)}>↗</button><button type="button" disabled={busy||saving} title="Delete object" aria-label={`Delete ${object.name}`} onClick={()=>onDelete(object.id)}>×</button></div></div>
          </article>;
        })}
        {marquee && <div className="pm-canvas-marquee" aria-hidden="true" style={{left:marquee.bounds.x,top:marquee.bounds.y,width:marquee.bounds.width,height:marquee.bounds.height}} />}
        {!objects.length&&<div className="pm-canvas-empty">{graph.objects.length?'No matching objects':'Choose a tool below to start your market map.'}</div>}
      </div></div>
    </div>
    {positionTrace && !marquee && <details className="pm-position-path-timeline">
      <summary>Position path · {positionTrace.objects.size} cards · {positionEvents.length} recorded events</summary>
      {positionEvents.length ? <ol>{positionEvents.map(({event, object}) => <li key={event.id}>
        <time dateTime={event.eventTime}>{event.eventTime.replace('T', ' ')}</time>
        <span>{object.name} · {ontology?.objectTypes.find(type => type.id === object.type)?.methods.find(method => method.id === event.method)?.label || event.method}</span>
      </li>)}</ol> : <p>No recorded events in this path.</p>}
    </details>}
    <div className="pm-canvas-view-controls" role="toolbar" aria-label="Canvas view controls">
      {(positionTrace || attachedTrace) && <button type="button" onClick={()=>fitObjects(objects.filter(object=>trace?.objects.has(object.id)))} title="Fit highlighted cards">Fit path</button>}
      {positionTrace && <button type="button" onClick={()=>setPositionTrace(null)} title="Clear the position path highlight">Clear Position path</button>}
      <button type="button" aria-label="Zoom out" title="Zoom out" disabled={zoom<=.35} onClick={()=>changeZoom(zoom-.1)}>
        <CanvasViewIcon name="minus"/>
      </button>
      <button type="button" className="pm-canvas-zoom-value" aria-label={`Zoom ${Math.round(zoom*100)}%. Reset zoom`} title="Reset zoom" onClick={()=>changeZoom(1)}>{Math.round(zoom*100)}%</button>
      <button type="button" aria-label="Zoom in" title="Zoom in" disabled={zoom>=1.6} onClick={()=>changeZoom(zoom+.1)}>
        <CanvasViewIcon name="plus"/>
      </button>
      <button type="button" className="pm-canvas-fit" aria-label="Fit all" title="Fit all" onClick={fitAll}><CanvasViewIcon name="fit"/></button>
      <button type="button" aria-label={`Conditional canvases${graph.scenarios?.length ? `, ${graph.scenarios.length}` : ''}`} title="Conditional canvases" onClick={onScenarios}>
        <CanvasViewIcon name="branches"/>
        {!!graph.scenarios?.length&&<span className="pm-canvas-control-indicator" aria-hidden="true"/>}
      </button>
      <button type="button" aria-label="Canvas keyboard shortcuts" title="Keyboard shortcuts" aria-expanded={showShortcuts} onClick={()=>setShowShortcuts(previous=>!previous)}><CanvasViewIcon name="keyboard"/></button>
    </div>
    {showShortcuts&&<aside className="pm-canvas-shortcuts" aria-label="Canvas keyboard shortcuts"><header><strong>Canvas shortcuts</strong><button type="button" className="pm-icon" aria-label="Close keyboard shortcuts" onClick={()=>{setShowShortcuts(false);focusCanvas();}}>×</button></header><dl>
      <dt>Tab / Shift Tab</dt><dd>Move focus between controls</dd>
      <dt>Click / Space</dt><dd>Select an object</dd>
      <dt>⌘/Ctrl-click or drag</dt><dd>Select cards for Maya. Start a drag on empty canvas.</dd>
      <dt>Shift-drag</dt><dd>Add cards to the Maya selection</dd>
      <dt>Double-click / Enter</dt><dd>View selected object</dd>
      <dt>F2</dt><dd>Edit selected object</dd>
      <dt>⌘/Ctrl D or D</dt><dd>Duplicate the selected card</dd>
      <dt>Arrows</dt><dd>Move object 10 px</dd>
      <dt>Scroll / middle-drag</dt><dd>Pan the canvas. Space-drag also works on the background.</dd>
      <dt>Drag near an edge</dt><dd>Scroll while selecting, moving or connecting objects</dd>
      <dt>Shift Arrows / Alt Arrows</dt><dd>Move 40 px / 1 px</dd>
      <dt>Backspace / Delete</dt><dd>Delete selected object or relationship</dd>
      <dt>R / C</dt><dd>Record interaction / start connection</dd>
      <dt>⌘/Ctrl Z</dt><dd>Undo unsaved change{!canUndo?' (none yet)':''}</dd>
      <dt>⌘/Ctrl Shift Z / Ctrl Y</dt><dd>Redo{!canRedo?' (none yet)':''}</dd>
      <dt>⌘/Ctrl S</dt><dd>Save Market</dd>
      <dt>+ / − / 0 / F</dt><dd>Zoom in / out / reset / fit all</dd>
      <dt>Escape</dt><dd>Cancel connection or clear selection</dd>
    </dl></aside>}
    {source&&!target&&<div className="pm-connection-hint" role="status">{source.name} → Choose another object<button type="button" aria-label="Cancel connection" onClick={cancelConnection}>×</button></div>}
    {source&&target&&<div ref={connectionMenuRef} className="pm-relationship-choices" style={menuPosition} role="dialog" aria-label={`${source.name} relationship to ${target.name}`} onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();cancelConnection();focusCanvas();}}}>
      <header><span>{editingEdge?.type==='uses_strategy'? `${target.name} → ${source.name}` : `${source.name} → ${target.name}`}</span><button type="button" aria-label="Cancel relationship selection" onClick={cancelConnection}>×</button></header>
      {(editingEdge||linkChoices.length>0)&&<form className="pm-relationship-name" onSubmit={event=>{
        event.preventDefault();
        if(editingEdge&&!busy&&!saving)void operate({action:'update_link',relationshipId:editingEdge.id,name:linkName});
      }}>
        <label>Connection name<input maxLength={80} value={linkName} placeholder="Optional label" onChange={event=>setLinkName(event.target.value)}/></label>
        {editingEdge&&<button type="submit" className="pm-button" disabled={busy||saving||linkName===(editingEdge.name||'')}>Rename</button>}
      </form>}
      {loadingChoices?<p role="status">Loading relationships…</p>:linkChoices.length?<div className="pm-relationship-options">{linkChoices.map(choice=><button key={`${choice.type}:${choice.priority||''}`} type="button" disabled={busy||saving} onClick={()=>void chooseRelationship(choice)}>{choice.label}{choice.priority&&<small>{choice.priority}</small>}</button>)}</div>:<p>{choiceMessage||'No supported relationship in this direction.'}</p>}
      {choiceMessage&&!!linkChoices.length&&<p role="alert">{choiceMessage}</p>}
      {editingEdge&&<div className="pm-relationship-properties"><label>Role status<select value={editingEdge.status} disabled={busy||saving} onChange={event=>void operate({action:'update_link',relationshipId:editingEdge.id,status:event.target.value})}>{['Active','Failed','Inactive'].map(value=><option key={value}>{value}</option>)}</select></label>{['within','contains','has_leg','aligns_with'].includes(editingEdge.type)&&<label>Parent alignment<select value={editingEdge.alignment||''} disabled={busy||saving} onChange={event=>void operate({action:'update_link',relationshipId:editingEdge.id,alignment:event.target.value})}><option value="">Not evaluated</option>{['Aligned','Countertrend','Internal Rotation','Transitioning','Unresolved'].map(value=><option key={value}>{value}</option>)}</select></label>}</div>}
      {editingEdge&&<button type="button" className="pm-delete-relationship" disabled={busy||saving} onClick={async()=>{if(await operate({action:'unlink',relationshipId:editingEdge.id}))cancelConnection();}}>Delete connection</button>}
    </div>}
  </div>;
}
