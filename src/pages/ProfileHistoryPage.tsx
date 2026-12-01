import { useEffect, useMemo, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import ToolPageShell, { ToolPageIntro } from '../components/Layout/ToolPageShell';
import { ActionSpinner } from '../components/UI/LoadingSpinners';
import { useNetra } from '../context/NetraContext';
import { RootState } from '../store';
import { TradeLog } from '../types';

const BLUE = '#4169E1';
type RangeKey = 'today' | 'week' | 'month' | '3month' | 'all';
const RANGES: Array<{ key: RangeKey; label: string }> = [{ key: 'today', label: 'Today' }, { key: 'week', label: '1 Week' }, { key: 'month', label: '1 Month' }, { key: '3month', label: '3 Months' }, { key: 'all', label: 'All' }];

function operator(log: TradeLog) { return log.created_by || log.username || (log.phase1?.username as string | undefined) || 'Unknown'; }
function model(log: TradeLog) { return String(log.model_id || log.phase1?.model_id || 'pinaka').toLowerCase(); }
function asset(log: TradeLog) { return log.phase2?.asset_ticker || log.phase1?.asset_ticker || log.asset || log.assetName || '—'; }
function outcome(log: TradeLog) { return String(log.phase4?.outcome || ''); }
function pnl(log: TradeLog) { const canonical = log.phase_9?.trade_1 as Record<string, any> | undefined; const raw = log.phase4?.pl ?? log.phase3?.pnl ?? log.phase9?.[0]?.pl ?? canonical?.stats?.pnl ?? 0; const value = Number(raw); return Number.isFinite(value) ? value : 0; }
function rMultiple(log: TradeLog) { const raw = log.phase4?.r_multiple ?? log.phase3?.r_multiple ?? (log as unknown as { r_multiple?: number }).r_multiple ?? 0; const value = Number(raw); return Number.isFinite(value) ? value : 0; }
function date(log: TradeLog) { return log.timestamp?.slice(0, 10) || '—'; }
function closed(log: TradeLog) { const canonical = log.phase_9?.trade_1 as Record<string, any> | undefined; return Boolean(log.closed || outcome(log) || log.phase3?.exit_price || canonical?.trade?.exit?.closed); }
function withinRange(timestamp: string | undefined, range: RangeKey) { if (range === 'all') return true; if (!timestamp) return false; const current = new Date(timestamp); const end = new Date(); if (range === 'today') return current.toISOString().slice(0, 10) === end.toISOString().slice(0, 10); const start = new Date(end); start.setDate(end.getDate() - (range === 'week' ? 7 : range === 'month' ? 30 : 90)); return current >= start && current <= end; }
function money(value: number) { const sign = value > 0 ? '+' : value < 0 ? '-' : ''; return `${sign}₹${Math.abs(value).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`; }

export default function ProfileHistoryPage() {
  const navigate = useNavigate();
  const { tradeLogs, fetchLogs, resumeSession, session } = useNetra();
  const loading = useSelector((state: RootState) => state.logs.isLoadingTradeLogs);
  const username = session?.userName || '';
  const [range, setRange] = useState<RangeKey>('all');
  const [selectedModel, setSelectedModel] = useState('all');
  const records = useRef<HTMLElement>(null);
  const openRecords = () => {
    records.current?.focus({ preventScroll: true });
    records.current?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };

  useEffect(() => { fetchLogs('all'); }, [fetchLogs]);

  const models = useMemo(() => Array.from(new Set(tradeLogs.map(model))).sort(), [tradeLogs]);
  const rows = useMemo(() => tradeLogs.filter(log => operator(log).toLowerCase() === username.toLowerCase() && (selectedModel === 'all' || model(log) === selectedModel) && withinRange(log.timestamp, range)).sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()), [range, selectedModel, tradeLogs, username]);
  const closedRows = rows.filter(closed);
  const netPnl = closedRows.reduce((sum, log) => sum + pnl(log), 0);

  return <ToolPageShell className="ledger-page" graphic="profile" accent={BLUE} background="#f7f8fb" title="Ledger" description="Saved terminal sessions and trade records for the active operator." onBack={() => navigate('/home')}>
    <ToolPageIntro label="Your research and trade history" title={<>Review saved sessions<br />and trade records.</>} onOpen={openRecords}>
      <p>The Ledger brings your saved terminal sessions and recorded trades into one archive. Find a record by date or product, inspect its asset, outcome and recorded P&amp;L, then return to the original terminal.</p>
      <p>The summary and records below follow the same filters, so you can review a single period or your full history.</p>
    </ToolPageIntro>
    <section className="platform-panel profile-history-summary"><div><span>Records</span><strong>{rows.length}</strong></div><div><span>Settled trades</span><strong>{closedRows.length}</strong></div><div><span>Recorded P&amp;L</span><strong className={netPnl >= 0 ? 'is-positive' : 'is-negative'}>{money(netPnl)}</strong></div></section>
    <section ref={records} tabIndex={-1} aria-label="Ledger records workspace" className="platform-panel profile-history-ledger">
      <div className="platform-filter-rail"><div className="platform-range-tabs">{RANGES.map(item => <button key={item.key} className={range === item.key ? 'is-active' : ''} onClick={() => setRange(item.key)}>{item.label}</button>)}</div><div className="platform-filter-controls"><select value={selectedModel} onChange={event => setSelectedModel(event.target.value)} aria-label="History model"><option value="all">All Models</option>{models.map(item => <option key={item} value={item}>{item.toUpperCase()}</option>)}</select></div></div>
      <div className="platform-panel-header"><div><span className="platform-panel-label">Execution archive</span><h2>Saved records</h2></div><span className="platform-panel-meta">{rows.length} in scope</span></div>
      {loading ? <div className="platform-loading-state"><ActionSpinner label="Loading history" /></div> : <div className="profile-history-table-wrap"><table className="profile-history-table"><thead><tr>{['Date', 'Record', 'Model', 'Asset', 'P&L', 'R', 'State', ''].map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>{rows.length ? rows.map(log => { const result = outcome(log) || (closed(log) ? 'Closed' : 'Session'); const logPnl = pnl(log); const logR = rMultiple(log); return <tr key={log.id}><td>{date(log)}</td><td><strong>{log.name || log.id}</strong><span>{log.id}</span></td><td className="is-accent">{model(log)}</td><td>{asset(log)}</td><td className={logPnl >= 0 ? 'is-positive' : 'is-negative'}>{money(logPnl)}</td><td>{logR >= 0 ? '+' : ''}{logR.toFixed(2)}R</td><td>{result}</td><td><button className="platform-row-action" onClick={() => resumeSession(log)}>Open Terminal</button></td></tr>; }) : <tr><td colSpan={8} className="profile-history-empty">No records in this scope</td></tr>}</tbody></table></div>}
    </section>
  </ToolPageShell>;
}
