import {useState} from 'react';
import {useNetra} from '@/context/NetraContext';
import {useNetraUtils} from '@/hooks/useNetraUtils';
import {API_BASE} from '@/utils/constants';
import {useMarketMap} from './MarketMapContext';
import type {ExternalPattern} from './types';

export default function CrossMarketReference({objectId}:{objectId:string}){
  const {activeSessionId}=useNetra();
  const {getAuthHeaders}=useNetraUtils();
  const {operate,busy,saving}=useMarketMap();
  const [sessionId,setSessionId]=useState('');
  const [patterns,setPatterns]=useState<ExternalPattern[]>([]);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState('');
  const load=async()=>{
    setLoading(true);setError('');setPatterns([]);
    try{
      const response=await fetch(`${API_BASE}/api/logs/${encodeURIComponent(activeSessionId||'')}/market-map/external-patterns?source_session_id=${encodeURIComponent(sessionId.trim())}`,{headers:getAuthHeaders()});
      const body=await response.json();if(!response.ok)throw new Error(body.detail||'Could not load saved patterns');
      setPatterns(body.patterns||[]);if(!body.patterns?.length)setError('No patterns in this terminal’s saved market map.');
    }catch(error){setError(error instanceof Error?error.message:'Could not load patterns');}finally{setLoading(false);}
  };
  return <details className="pm-view-section"><summary>Cross-market divergence</summary><p className="pm-view-muted">Link a saved pattern from another instrument. Access is checked on both terminals; its saved revision stays pinned.</p><div className="pm-chart-time-controls"><input aria-label="Source terminal ID" placeholder="Source terminal ID" value={sessionId} onChange={event=>{setSessionId(event.target.value);setPatterns([]);}}/><button className="pm-button" type="button" disabled={!sessionId.trim()||loading} onClick={()=>void load()}>{loading?'Loading…':'Find patterns'}</button></div>{error&&<p role="alert">{error}</p>}{patterns.map(pattern=><button type="button" key={pattern.id} className="pm-view-link" disabled={busy||saving} onClick={async()=>{if(await operate({action:'import_reference',objectId,sourceSessionId:pattern.sourceSessionId,sourceObjectId:pattern.sourceObjectId}))setPatterns([]);}}>{pattern.asset} · {pattern.name} · {pattern.timeframe}<small>Revision {pattern.sourceRevision} · Link divergence ↗</small></button>)}</details>;
}
