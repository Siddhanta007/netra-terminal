import { useEffect, useState } from 'react';
import { useNetraUtils } from '@/hooks/useNetraUtils';
import { API_BASE } from '@/utils/constants';
import { ActionSpinner } from '@/components/UI/LoadingSpinners';
import './position-trade-records.css';

type ExitRecord = {
  id:string; quantity:string; average_entry_price:string; exit_price:string; net_pnl:string; closed_at:string;
  instrument:{currency:string};
};
const money=(value:string,currency:string)=>new Intl.NumberFormat('en-IN',{style:'currency',currency,maximumFractionDigits:2}).format(Number(value));

/** Each card is an authoritative realised exit, not another editable position. */
export default function PositionTradeRecords({positionId,revision}: {positionId:string;revision?:number}) {
  const {getAuthHeaders}=useNetraUtils();
  const [rows,setRows]=useState<ExitRecord[]>([]);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState('');
  useEffect(()=>{
    const controller=new AbortController();
    setLoading(true);setError('');setRows([]);
    void fetch(`${API_BASE}/api/ledger/positions/${encodeURIComponent(positionId)}/trades`,{headers:getAuthHeaders(),signal:controller.signal})
      .then(async response=>{if(!response.ok)throw new Error('Saved exit records could not load.');return response.json();})
      .then((records:ExitRecord[])=>{if(!controller.signal.aborted)setRows(records);})
      .catch(cause=>{if(!controller.signal.aborted)setError(cause instanceof Error?cause.message:'Saved exit records could not load.');})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return()=>controller.abort();
  },[positionId,revision,getAuthHeaders]);
  if(!loading&&!error&&!rows.length)return null;
  return <section className="position-exit-records" aria-label="Realised trades from this position">
    <header><strong>Realised trades</strong><span>{rows.length?`${rows.length} saved exit${rows.length===1?'':'s'}`:''}</span></header>
    {loading&&<ActionSpinner compact label="Loading exits"/>}
    {error&&<p role="alert">{error}</p>}
    <div className="position-exit-grid">{rows.map((row,index)=><article key={row.id}>
      <header><strong>Trade {index+1}</strong><time dateTime={row.closed_at}>{new Date(row.closed_at).toLocaleString(undefined,{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'})}</time></header>
      <dl><div><dt>Quantity</dt><dd>{row.quantity}</dd></div><div><dt>Entry</dt><dd>{row.average_entry_price}</dd></div><div><dt>Exit</dt><dd>{row.exit_price}</dd></div></dl>
      <footer><span>Net P/L</span><strong className={Number(row.net_pnl)<0?'is-loss':'is-gain'}>{money(row.net_pnl,row.instrument.currency||'INR')}</strong></footer>
    </article>)}</div>
  </section>;
}
