import { useEffect, useState } from 'react';
import { useNetraUtils } from '@/hooks/useNetraUtils';
import { API_BASE } from '@/utils/constants';
import { ActionSpinner } from '@/components/UI/LoadingSpinners';
import './position-trade-records.css';

type ExitRecord = {
  id:string; quantity:string; average_entry_price:string; exit_price:string; charges?:string; net_pnl:string; closed_at:string;
  instrument:{currency:string};
};
const money=(value:string,currency:string)=>new Intl.NumberFormat('en-IN',{style:'currency',currency,maximumFractionDigits:2}).format(Number(value));

/** Ledger rows for saved partial and final exits from this position. */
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
  return <section className="position-exit-records" aria-label="Closed trades">
    <header><strong>Closed Trades</strong>{rows.length > 0 && <span>{rows.length} saved {rows.length === 1 ? 'exit' : 'exits'}</span>}</header>
    {loading ? <ActionSpinner compact label="Loading closed trades" /> : error ? <p role="alert">{error}</p> : !rows.length ? (
      <p>No saved exits yet.</p>
    ) : <div className="position-exit-table">
      <table aria-label="Realised exits from this position">
        <thead><tr>
          <th scope="col">Trade</th><th scope="col">Closed</th><th scope="col">Quantity</th>
          <th scope="col">Avg. Entry</th><th scope="col">Exit Price</th><th scope="col">Charges</th><th scope="col">Net P&amp;L</th>
        </tr></thead>
        <tbody>{rows.map((row, index) => <tr key={row.id}>
          <th scope="row">Trade {index + 1}</th>
          <td><time dateTime={row.closed_at}>{new Date(row.closed_at).toLocaleString(undefined, {
            day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
          })}</time></td>
          <td>{row.quantity}</td><td>{row.average_entry_price}</td><td>{row.exit_price}</td>
          <td>{row.charges == null ? '—' : money(row.charges, row.instrument.currency || 'INR')}</td>
          <td className={Number(row.net_pnl) < 0 ? 'is-loss' : Number(row.net_pnl) > 0 ? 'is-gain' : undefined}>
            {money(row.net_pnl, row.instrument.currency || 'INR')}
          </td>
        </tr>)}</tbody>
      </table>
    </div>}
  </section>;
}
