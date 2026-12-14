import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useNetra } from '@/context/NetraContext';
import { useNetraUtils } from '@/hooks/useNetraUtils';
import { API_BASE } from '@/utils/constants';
import { emptyMap, MARKET_MEMORY_EVENT, type MarketGraph, type MarketObject, type Ontology, type LibraryStrategy } from './types';
import { MAX_MAYA_CARDS, type CanvasTrace } from './graphSelection';
import './market-workspace.css';

type Result = { graph: MarketGraph; objectId?: string; path?: {objects: MarketObject[]; relationships: MarketGraph['relationships']} | null; evaluation?: Record<string,{result:string}> };
type MayaFocus = { kind: 'cards'; ids: string[] } | { kind: 'setup'; id: string } | null;
type MarketContextValue = { graph: MarketGraph; saved: MarketGraph; ontology: Ontology | null; dirty: boolean; busy: boolean; saving: boolean; strategies: LibraryStrategy[]; selectedId: string | null; mayaFocus: MayaFocus; setMayaFocus: (focus: MayaFocus) => void; askMaya: (object: MarketObject) => void; positionTrace: CanvasTrace | null; setPositionTrace: (trace: CanvasTrace | null) => void; select: (id: string | null) => void; operate: (operation: Record<string, unknown>) => Promise<Result | null>; save: () => Promise<void>; reset: () => void; edit: (object: MarketObject) => void; undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean };
const Context = createContext<MarketContextValue | null>(null);
export function useMarketMap() { const value = useContext(Context); if (!value) throw new Error('Market Map provider is missing'); return value; }

export default function MarketMapProvider({children, onOpenMaya}: {children: ReactNode; onOpenMaya: () => void}) {
  const {SYSTEM_DATA, selections, setSelections, activeSessionId, session, tradeName, showToast} = useNetra();
  const {getAuthHeaders} = useNetraUtils();
  const suppliedOntology = (SYSTEM_DATA as unknown as {marketOntology?: Ontology}).marketOntology || null;
  const [refreshedOntology,setRefreshedOntology] = useState<Ontology|null>(null);
  const ontology = refreshedOntology || suppliedOntology;
  useEffect(()=>{
    if(!suppliedOntology||suppliedOntology.objectTypes.every(type=>Array.isArray(type.coordinateFields)&&'identityField' in type&&type.methods.every(method=>'input' in method)))return;
    // An open terminal may retain the catalogue from before a schema update.
    // Reload presentation metadata, without replacing its graph or local drafts.
    const controller=new AbortController();
    void fetch(`${API_BASE}/api/system-data`,{headers:getAuthHeaders(),signal:controller.signal})
      .then(async response=>{if(!response.ok)throw new Error('Could not refresh object definitions');return response.json();})
      .then((data:{marketOntology?:Ontology})=>{
        if(!controller.signal.aborted&&data.marketOntology?.objectTypes.every(type=>Array.isArray(type.coordinateFields)&&'identityField' in type&&type.methods.every(method=>'input' in method)))setRefreshedOntology(data.marketOntology);
      })
      .catch(error=>{if(!controller.signal.aborted)console.error('Object definitions refresh failed',error);});
    return()=>controller.abort();
  },[suppliedOntology,getAuthHeaders]);
  const fromServer = selections.executionObservations?.marketMap as MarketGraph | undefined;
  const initial = fromServer || emptyMap(session?.assetName || '', tradeName);
  const [saved, setSaved] = useState<MarketGraph>(initial);
  const [mayaFocus, setMayaFocus] = useState<MayaFocus>(null);
  const [positionTrace, setPositionTrace] = useState<CanvasTrace | null>(null);
  const askMaya = (object: MarketObject) => {
    if (!saved.objects.some(item => item.id === object.id)) return;
    if (object.type === 'setup') {
      setMayaFocus({kind: 'setup', id: object.id});
      onOpenMaya();
      return;
    }
    const ids = mayaFocus?.kind === 'cards' ? mayaFocus.ids : [];
    if (!ids.includes(object.id) && ids.length >= MAX_MAYA_CARDS) {
      showToast(`Maya can attach up to ${MAX_MAYA_CARDS} cards at a time.`, 'error');
      return;
    }
    if (!ids.includes(object.id)) setMayaFocus({kind: 'cards', ids: [...ids, object.id]});
    onOpenMaya();
  };
  const [graph, setGraph] = useState<MarketGraph>(initial);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selectedId, select] = useState<string | null>(null);
  const [strategies, setStrategies] = useState<LibraryStrategy[]>([]);
  const history = useRef<{past:MarketGraph[];future:MarketGraph[]}>({past:[],future:[]});
  const [historyState,setHistoryState]=useState({canUndo:false,canRedo:false});
  const clearHistory=()=>{history.current={past:[],future:[]};setHistoryState({canUndo:false,canRedo:false});};
  const lock = useRef(false);
  const scopeRef = useRef('');
  const graphRef = useRef(graph);
  graphRef.current = graph;
  const selectionsRef=useRef(selections);
  selectionsRef.current=selections;
  const draftKey = `netra:market-draft:${session?.userName || ''}:${activeSessionId || ''}`;
  useEffect(() => {
    scopeRef.current = draftKey;
    clearHistory();
    const base = fromServer || emptyMap(session?.assetName || '', tradeName);
    setSaved(base); setGraph(base); setDirty(false); select(null);
    setMayaFocus(null); setPositionTrace(null);
    try {
      const draft = JSON.parse(localStorage.getItem(draftKey) || 'null');
      if (['pinaka.market-map.v1','pinaka.market-map.v2'].includes(draft?.schemaVersion) && draft.revision === base.revision) {
        setGraph(draft); setDirty(true);
      }
    } catch { /* A corrupt local draft cannot replace the saved map. */ }
  }, [draftKey]);
  useEffect(() => {
    setMayaFocus(focus => {
      if (!focus) return focus;
      const ids = new Set(graph.objects.map(object => object.id));
      if (focus.kind === 'setup') return ids.has(focus.id) ? focus : null;
      const remaining = focus.ids.filter(id => ids.has(id));
      if (remaining.length === focus.ids.length) return focus;
      return remaining.length ? { kind: 'cards', ids: remaining } : null;
    });
  }, [graph.objects]);
  useEffect(() => {
    if (fromServer && (fromServer.revision !== saved.revision || !saved.objects.length&&fromServer.objects.length>0) && !dirty && !lock.current) {
      setSaved(fromServer); setGraph(fromServer);clearHistory();
    }
  }, [fromServer, saved.revision, dirty]);
  useEffect(()=>{
    if(!activeSessionId||(graph.schemaVersion!=='pinaka.market-map.v1'&&saved.schemaVersion!=='pinaka.market-map.v1')||lock.current)return;
    const controller=new AbortController(),requestScope=draftKey;
    const draft=graphRef.current,base=saved;
    lock.current=true;setBusy(true);
    const normalize=async(value:MarketGraph)=>{
      const response=await fetch(`${API_BASE}/api/logs/${encodeURIComponent(activeSessionId)}/market-map/normalize`,{
        method:'POST',headers:getAuthHeaders({'Content-Type':'application/json'}),body:JSON.stringify({graph:value}),signal:controller.signal,
      });
      const body=await response.json();if(!response.ok)throw new Error(body.detail||'Could not load earlier market map');
      return body.graph as MarketGraph;
    };
    void Promise.all([normalize(draft),normalize(base)]).then(([next,original])=>{
      if(controller.signal.aborted||scopeRef.current!==requestScope||graphRef.current!==draft)return;
      graphRef.current=next;setGraph(next);setPositionTrace(null);setSaved(original);clearHistory();
    }).catch(error=>{if(!controller.signal.aborted)showToast(error.message,'error');})
      .finally(()=>{if(!controller.signal.aborted){lock.current=false;setBusy(false);}});
    return()=>{controller.abort();lock.current=false;setBusy(false);};
  },[activeSessionId,draftKey,graph.schemaVersion,saved.schemaVersion,getAuthHeaders]);
  useEffect(() => {
    if (!activeSessionId || !dirty) return;
    try { localStorage.setItem(draftKey, JSON.stringify(graph)); } catch { /* In-memory draft remains editable. */ }
  }, [graph, dirty, draftKey, activeSessionId]);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_BASE}/api/strategies`, {headers: getAuthHeaders(), signal: controller.signal})
      .then(async response => { if (!response.ok) return; const body = await response.json(); setStrategies(body.strategies || []); })
      .catch(() => undefined);
    return () => controller.abort();
  }, [getAuthHeaders]);
  const operate = async (operation: Record<string, unknown>) => {
    if (lock.current || !activeSessionId) return null;
    lock.current = true; setBusy(true);
    const requestScope = draftKey;
    try {
      const response = await fetch(`${API_BASE}/api/logs/${encodeURIComponent(activeSessionId)}/market-map/operations`, {
        method: 'POST', headers: getAuthHeaders({'Content-Type':'application/json'}), body: JSON.stringify({graph: graphRef.current, operation}),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || 'Could not update the map');
      if (scopeRef.current !== requestScope) return null;
      if(String(operation.action).startsWith('evaluate_'))return body as Result;
      history.current.past=[...history.current.past,graphRef.current].slice(-50);
      history.current.future=[];
      setHistoryState({canUndo:true,canRedo:false});
      graphRef.current = body.graph;
      setGraph(body.graph); setDirty(true); setPositionTrace(null);
      return body as Result;
    } catch (error) { showToast(error instanceof Error ? error.message : 'Map update failed', 'error'); return null; }
    finally { lock.current = false; setBusy(false); }
  };
  const save = async () => {
    if (lock.current || !activeSessionId || !dirty) return;
    lock.current = true; setSaving(true);
    const requestScope = draftKey;
    try {
      const response = await fetch(`${API_BASE}/api/logs/${encodeURIComponent(activeSessionId)}/market-map`, {
        method:'PUT', headers:getAuthHeaders({'Content-Type':'application/json'}), body:JSON.stringify({graph:graphRef.current}),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail || 'Could not save the map');
      if (scopeRef.current !== requestScope) return;
      graphRef.current=body.graph;setGraph(body.graph); setSaved(body.graph); setDirty(false);clearHistory();
      const latest=selectionsRef.current;
      setSelections({...latest, executionObservations:{...latest.executionObservations,marketMap:body.graph}});
      localStorage.removeItem(draftKey);
      window.dispatchEvent(new CustomEvent('netra:session-revision-changed', {detail:{sessionId:activeSessionId, revision:body.state_revision}}));
      window.dispatchEvent(new CustomEvent(MARKET_MEMORY_EVENT, {detail:{sessionId:activeSessionId}}));
      showToast('Market Map saved. Maya and new positions can use this revision.');
    } catch(error) { showToast(error instanceof Error ? error.message : 'Market save failed', 'error'); }
    finally {lock.current = false; setSaving(false);}
  };
  const restoreDraft=(next:MarketGraph)=>{
    graphRef.current=next;setGraph(next);setPositionTrace(null);
    const changed=JSON.stringify(next)!==JSON.stringify(saved);
    setDirty(changed);
    if(!changed)localStorage.removeItem(draftKey);
    if(selectedId&&!next.objects.some(object=>object.id===selectedId))select(null);
    setHistoryState({canUndo:history.current.past.length>0,canRedo:history.current.future.length>0});
  };
  const undo=()=>{
    if(lock.current||!history.current.past.length)return;
    const previous=history.current.past.pop()!;
    history.current.future.push(graphRef.current);restoreDraft(previous);
  };
  const redo=()=>{
    if(lock.current||!history.current.future.length)return;
    const next=history.current.future.pop()!;
    history.current.past.push(graphRef.current);restoreDraft(next);
  };
  const reset = () => { if (!lock.current) {graphRef.current=saved;setGraph(saved); setDirty(false); select(null);setPositionTrace(null);clearHistory(); localStorage.removeItem(draftKey);} };
  const edit = useCallback((object: MarketObject) => {select(object.id); window.dispatchEvent(new CustomEvent('netra:edit-market-object', {detail:{id:object.id}}));}, []);
  return <Context.Provider value={{graph,saved,ontology,dirty,busy,saving,strategies,selectedId,mayaFocus,setMayaFocus,askMaya,positionTrace,setPositionTrace,select,operate,save,reset,edit,undo,redo,...historyState}}>{children}</Context.Provider>;
}
