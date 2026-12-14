import { useEffect, useRef, useState } from 'react';
import { useNetraUtils } from '@/hooks/useNetraUtils';
import { API_BASE } from '@/utils/constants';
import { ActionSpinner } from '@/components/UI/LoadingSpinners';
import './closed-trade-records.css';

type ClosedRecord = {
  id: string; revision: number; record_id: string; label: string; closed_at: string;
  instrument: { symbol: string; currency: string }; direction: string;
  strategy?: { name?: string; strategy_id: string }; setup_id?: string;
  state: { realised_net_pnl: string }; completed_trade_ids: string[];
  commit: { status?: string; at?: string };
};
const label = (key: string) => key.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2');
function SavedEvidence({ value, name }: { value: unknown; name: string }) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'object') return <div className="closed-record-value"><span>{label(name)}</span><strong>{String(value)}</strong></div>;
  const entries = Object.entries(value).filter(([key]) => !['audit', 'embedding', 'projection_pending'].includes(key));
  if (!entries.length) return null;
  return <details className="closed-record-evidence"><summary>{label(name)} <small>{entries.length}</small></summary>
    {entries.map(([key, item]) => <SavedEvidence key={key} name={Array.isArray(value) ? `Record ${Number(key) + 1}` : key} value={item} />)}
  </details>;
}

/** Shared by every product: the only UI which commits a closed record to memory. */
export default function ClosedTradeRecords({ sourceSessionId, portfolioId, positionId, refreshKey = '', readOnly = false }: {
  sourceSessionId?: string | null; portfolioId?: string; positionId?: string; refreshKey?: string | number; readOnly?: boolean;
}) {
  const { getAuthHeaders, showToast } = useNetraUtils();
  const [rows, setRows] = useState<ClosedRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [records, setRecords] = useState<Record<string, { position: unknown; lifecycle: unknown; trades: unknown }>>({});
  const [loadingRecord, setLoadingRecord] = useState<string | null>(null);
  const [committing, setCommitting] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const pending = useRef(false);
  const scope = useRef('');
  const currentScope = `${sourceSessionId || ''}:${portfolioId || ''}:${positionId || ''}`;
  scope.current = currentScope;
  useEffect(() => {
    const controller = new AbortController();
    setRows([]); setRecords({}); setExpanded(null); setError('');
    if (!positionId && !sourceSessionId && !portfolioId) { setLoading(false); return; }
    const params = new URLSearchParams(sourceSessionId ? { source_session_id: sourceSessionId } : { portfolio_id: portfolioId! });
    setLoading(true);
    const url = positionId
      ? `${API_BASE}/api/ledger/positions/${encodeURIComponent(positionId)}/closed-record`
      : `${API_BASE}/api/ledger/closed-positions?${params}`;
    void fetch(url, { headers: getAuthHeaders(), signal: controller.signal })
      .then(async response => { if (!response.ok) throw new Error('Closed trades could not load.'); return response.json(); })
      .then(data => {
        if (controller.signal.aborted) return;
        if (positionId) {
          setRows([data]);
          setRecords({[positionId]: {position:data.position,lifecycle:data.lifecycle,trades:data.trades}});
        } else setRows(data);
      })
      .catch(cause => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Closed trades could not load.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [sourceSessionId, portfolioId, positionId, refreshKey, refresh, getAuthHeaders]);
  const open = async (row: ClosedRecord) => {
    if (expanded === row.id) { setExpanded(null); return; }
    setExpanded(row.id);
    if (records[row.id]) return;
    const requestScope = currentScope;
    setLoadingRecord(row.id);
    try {
      const response = await fetch(`${API_BASE}/api/ledger/positions/${encodeURIComponent(row.id)}/closed-record`, { headers: getAuthHeaders() });
      if (!response.ok) throw new Error('Saved evidence could not load.');
      const data = await response.json();
      if (scope.current === requestScope) setRecords(current => ({ ...current, [row.id]: data }));
    } catch (cause) { showToast(cause instanceof Error ? cause.message : 'Could not load record', 'error'); }
    finally { if (scope.current === requestScope) setLoadingRecord(null); }
  };
  const commit = async (row: ClosedRecord) => {
    if (pending.current || readOnly || row.commit.status === 'COMMITTED') return;
    pending.current = true; setCommitting(row.id);
    const requestScope = currentScope;
    try {
      const response = await fetch(`${API_BASE}/api/ledger/positions/${encodeURIComponent(row.id)}/commit`, {
        method: 'POST', headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ expected_revision: row.revision }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Commit failed. The trade remains saved.');
      if (scope.current === requestScope) setRows(current => current.map(item => item.id === row.id ? data : item));
      showToast('Closed trade committed to Historian memory', 'success');
    } catch (cause) { showToast(cause instanceof Error ? cause.message : 'Commit failed. The trade remains saved.', 'error'); }
    finally { pending.current = false; if (scope.current === requestScope) setCommitting(null); }
  };
  if (!positionId && !sourceSessionId && !portfolioId) return null;
  const sectionTitle = positionId ? 'Position History' : 'Closed trades';
  return <section className="closed-trade-records" aria-label={sectionTitle}>
    <header><strong>{sectionTitle} <small>{rows.length}</small></strong><button type="button" onClick={() => setRefresh(value => value + 1)} aria-label={`Refresh ${sectionTitle.toLowerCase()}`} disabled={loading}>↻</button></header>
    {loading && <p><ActionSpinner compact label="Loading closed trades" /></p>}
    {error && <p role="alert">{error}</p>}
    {!loading && !error && !rows.length && <p>Closed trades and their saved evidence will appear here.</p>}
    {rows.map(row => <article key={row.id}>
      <header><button type="button" className="closed-record-open" aria-expanded={expanded === row.id} onClick={() => void open(row)}>
        <strong>{positionId ? 'Position' : row.label} · {row.instrument.symbol}</strong>
        <span>{row.direction} · {new Date(row.closed_at).toLocaleString()} · {row.strategy?.name || row.strategy?.strategy_id || 'No strategy linked'}</span>
        <small>{row.setup_id ? `Setup ${row.setup_id} · ` : ''}{row.completed_trade_ids.length} exit record{row.completed_trade_ids.length === 1 ? '' : 's'} · {row.instrument.currency} {row.state.realised_net_pnl}</small>
      </button><button type="button" className="closed-record-commit" disabled={readOnly || !!committing || row.commit.status === 'COMMITTED'} onClick={() => void commit(row)}>
        {committing === row.id ? <ActionSpinner compact label="Committing" /> : row.commit.status === 'COMMITTED' ? 'Committed' : positionId ? 'Commit to Historian' : 'Commit Trade'}
      </button></header>
      {expanded === row.id && <div className="closed-record-detail">{loadingRecord === row.id ? <ActionSpinner compact label="Loading evidence" /> : records[row.id] && <>
        <SavedEvidence name="Executions and trade plan" value={records[row.id].position} />
        <SavedEvidence name="Market evidence and setup history" value={records[row.id].lifecycle} />
        <SavedEvidence name="Realised trade records" value={records[row.id].trades} />
      </>}</div>}
    </article>)}
  </section>;
}
