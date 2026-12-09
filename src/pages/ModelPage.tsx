// ModelPage — the Pinaka/Trishul trading-model showcase page (spec cards + slides).

import { useState, useEffect, useMemo, useRef } from 'react';
import Footer from '../components/Layout/Footer';
import ProductPageHero from '../components/Layout/ProductPageHero';
import type { CSSProperties } from 'react';
import { useSelector } from 'react-redux';
import { RootState } from '../store';
import { ModelPageData } from '../utils/modelData';
import { TradeLog } from '../types';
import { useNetra } from '../context/NetraContext';
import { API_BASE } from '../utils/constants';
import { useNetraUtils } from '../hooks/useNetraUtils';
import { fmtDate, SortIcon } from './modelPage/helpers';
import { PageGraphics } from '../components/UI/PageGraphics';
import { ActionSpinner } from '../components/UI/LoadingSpinners';
import TrishulInstruments from '../features/trishul/TrishulInstruments';

type ProductTradeStats = {
  completed_trade_count: number;
  wins: number;
  losses: number;
  breakeven: number;
  win_rate: number | null;
  totals: { currency: string; net_pnl: string; charges: string }[];
};

interface Props {
  model: ModelPageData;
  onBack: () => void;
  fetchLogs: (modelId: string) => void;
  resumeSession: (log: TradeLog) => void;
  onView?: (log: TradeLog) => void;
  initializeMission?: () => void;
  primaryActionLabel?: string;
  deleteTradeLog?: (id: string) => void;
  downloadCSV?: (modelId: string) => void;
  isDownloading?: boolean;
}

export default function ModelPage({ model, onBack, fetchLogs, resumeSession, onView, initializeMission, primaryActionLabel = 'Open Terminal', deleteTradeLog, downloadCSV, isDownloading }: Props) {
  const [slideIdx, setSlideIdx] = useState(0);
  const trishulStrategiesRef = useRef<HTMLDivElement>(null);
  const savedSessionsRef = useRef<HTMLDivElement>(null);
  const [search, setSearch] = useState('');
  const [sortCol, setSortCol] = useState('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [nameColumnWidth, setNameColumnWidth] = useState(180);
  const nameResizeRef = useRef<{ startX: number; startWidth: number } | null>(null);
  const tradeLogs = useSelector((s: RootState) => s.logs.tradeLogs);
  const isLoadingTradeLogs = useSelector((s: RootState) => s.logs.isLoadingTradeLogs);
  const modelTradeLogs = useMemo(() => tradeLogs.filter(log => {
    const storedModel = log.model_id || ((log as unknown as { metadata?: { model_id?: string } }).metadata?.model_id) || 'pinaka';
    return storedModel.toLowerCase() === model.id.toLowerCase();
  }), [tradeLogs, model.id]);
  const { session } = useNetra();
  const { getAuthHeaders } = useNetraUtils();
  const username = session?.userName || '';

  const [statsTab, setStatsTab]         = useState<'today' | 'week' | 'month' | '3month' | 'all'>('all');
  const [statsDate, setStatsDate]       = useState(new Date().toISOString().slice(0, 10));
  const [statsUser, setStatsUser]       = useState('');
  const [tradeStats, setTradeStats] = useState<ProductTradeStats | null>(null);
  const [tradeStatsError, setTradeStatsError] = useState(false);

  useEffect(() => {
    if (model.id !== 'pinaka' || !username) return;
    const controller = new AbortController();
    const query = new URLSearchParams();
    if (statsUser !== 'all') query.set('operator', statsUser || username);
    if (statsTab !== 'all') {
      const from = statsTab === 'today' && statsDate ? new Date(`${statsDate}T00:00:00`) : new Date();
      from.setHours(0, 0, 0, 0);
      const until = new Date(from);
      until.setDate(until.getDate() + 1);
      if (statsTab !== 'today') from.setDate(from.getDate() - { week: 6, month: 29, '3month': 89 }[statsTab]);
      query.set('from_at', from.toISOString());
      query.set('until_at', until.toISOString());
    }
    setTradeStats(null);
    setTradeStatsError(false);
    fetch(`${API_BASE}/api/ledger/products/pinaka/trade-statistics?${query}`, {
      headers: getAuthHeaders(), signal: controller.signal,
    }).then(response => {
      if (!response.ok) throw new Error('Could not load trade statistics');
      return response.json() as Promise<ProductTradeStats>;
    }).then(stats => {
      if (!controller.signal.aborted) setTradeStats(stats);
    }).catch(() => {
      if (!controller.signal.aborted) setTradeStatsError(true);
    });
    return () => controller.abort();
  }, [model.id, username, statsUser, statsDate, statsTab, getAuthHeaders]);

  useEffect(() => { if (model.id !== 'trishul') fetchLogs(model.id); }, [model.id, fetchLogs]);
  useEffect(() => {
    const t = setInterval(() => setSlideIdx(i => (i + 1) % model.slides.length), 6000);
    return () => clearInterval(t);
  }, [model.slides.length]);

  const [availableUsers, setAvailableUsers] = useState<string[]>([]);

  // Seed statsUser once session is known; don't override if user manually picked someone
  useEffect(() => {
    if (username && !statsUser) setStatsUser(username);
  }, [username]);

  // Fetch all operators across all models
  useEffect(() => {
    if (model.id === 'trishul') return;
    fetch(`${API_BASE}/api/users`, { headers: getAuthHeaders() })
      .then(r => r.json())
      .then((users: string[]) => {
        const merged = Array.from(new Set([...(username ? [username] : []), ...users]));
        setAvailableUsers(merged);
      })
      .catch(() => {
        if (username) setAvailableUsers([username]);
      });
  }, [username, getAuthHeaders, model.id]);

  const slide = model.slides[slideIdx];
  const { color } = model;

  const LEDGER_BG = '#ffffff';

  const handleSort = (col: string) => {
    if (sortCol === col) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortCol(col); setSortDir('desc'); }
  };

  const getLogOperator = (log: TradeLog) =>
    log.created_by || log.username || (log.phase1?.username as string | undefined) || '';

  const getLogAsset = (log: TradeLog) => {
    const canonicalTrade = ((log.phase_9 as Record<string, any> | undefined)?.trade_1?.trade || {}) as Record<string, any>;
    return String(
      log.assetName
      || log.phase2?.trading_asset
      || log.phase2?.asset_ticker
      || log.phase1?.assetName
      || log.phase1?.asset_ticker
      || log.asset
      || canonicalTrade.thesis_asset
      || canonicalTrade.execution_instrument
      || '',
    );
  };

  const getSessionSummary = (log: TradeLog) => log.session_summary || {
    schema_version: String(log.schema_version || 'phase3.app.v1'),
    state_revision: Number(log.state_revision || 0),
    updated_at: String(log.metadata?.updated_at || log.timestamp || ''),
    saved_record_count: 0,
    strategy_count: 0,
    live_event_count: 0,
    draft_trade_count: 0,
    committed_trade_count: 0,
    maya_event_count: 0,
  };



  const isWithinSelectedRange = (timestamp?: string) => {
    if (statsTab === 'all') return true;
    if (!timestamp) return false;

    const tradeDate = timestamp.slice(0, 10);
    if (statsTab === 'today') return tradeDate === statsDate;

    const daysByRange = { week: 7, month: 30, '3month': 90 } as const;
    const days = daysByRange[statsTab];
    const today = new Date();
    today.setHours(23, 59, 59, 999);
    const from = new Date(today);
    from.setDate(today.getDate() - days);
    return new Date(timestamp) >= from && new Date(timestamp) <= today;
  };

  const scopedLogs = modelTradeLogs.filter(log => {
    const selectedUser = (statsUser || username).toLowerCase();
    return (!selectedUser || selectedUser === 'all' || getLogOperator(log).toLowerCase() === selectedUser)
      && isWithinSelectedRange(log.timestamp);
  });
  const filteredLogs = scopedLogs
    .filter(l => {
      if (search) {
        const s = search.toLowerCase();
        const asset = getLogAsset(l).toLowerCase();
        const summary = getSessionSummary(l);
        const creator = getLogOperator(l).toLowerCase();
        if (!asset.includes(s) && !creator.includes(s) && !summary.schema_version.toLowerCase().includes(s) && !fmtDate(summary.updated_at || l.timestamp).toLowerCase().includes(s) && !(l.name || '').toLowerCase().includes(s)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      let va: string | number = 0, vb: string | number = 0;
      if (sortCol === 'date') { va = new Date(getSessionSummary(a).updated_at || a.timestamp).getTime(); vb = new Date(getSessionSummary(b).updated_at || b.timestamp).getTime(); }
      else if (sortCol === 'asset') { va = getLogAsset(a); vb = getLogAsset(b); }
      else if (sortCol === 'saved') { va = (a.session_summary?.market_object_count ?? -1); vb = (b.session_summary?.market_object_count ?? -1); }
      else if (sortCol === 'strategies') { va = getSessionSummary(a).strategy_count; vb = getSessionSummary(b).strategy_count; }
      else if (sortCol === 'events') { va = getSessionSummary(a).live_event_count; vb = getSessionSummary(b).live_event_count; }
      else if (sortCol === 'drafts') { va = getSessionSummary(a).draft_trade_count; vb = getSessionSummary(b).draft_trade_count; }
      else if (sortCol === 'trades') { va = getSessionSummary(a).committed_trade_count; vb = getSessionSummary(b).committed_trade_count; }
      else if (sortCol === 'created_by') { va = getLogOperator(a); vb = getLogOperator(b); }
      else if (sortCol === 'name') { va = a.name || ''; vb = b.name || ''; }
      if (va < vb) return sortDir === 'asc' ? -1 : 1;
      if (va > vb) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });

  const moneyTotals = (key: 'net_pnl' | 'charges') => tradeStats?.totals.map(total =>
    new Intl.NumberFormat('en-IN', { style: 'currency', currency: total.currency }).format(Number(total[key]))
  ).join(' / ') || '—';
  const performanceMetrics = tradeStats ? [
    { label: 'Recorded Exits', value: tradeStats.completed_trade_count },
    { label: 'Wins', value: tradeStats.wins },
    { label: 'Losses', value: tradeStats.losses },
    { label: 'Breakeven', value: tradeStats.breakeven },
    { label: 'Win Rate', value: tradeStats.win_rate === null ? '—' : `${tradeStats.win_rate}%` },
    { label: 'Net Realised P&L', value: moneyTotals('net_pnl') },
    { label: 'Charges', value: moneyTotals('charges') },
  ] : [];
  const ledgerGridTemplate = `${nameColumnWidth}px minmax(68px, .65fr) 86px minmax(76px, .7fr) 72px 72px 72px 68px 68px minmax(92px, .9fr)`;
  // Includes the remaining column minimums, grid gaps, and horizontal padding.
  // The default 180px name column now fits the standard model-page card.
  const ledgerMinWidth = nameColumnWidth + 802;

  return (
    <div className="model-page-root product-landing" style={{ '--product-accent': color, '--product-tint': model.id === 'pinaka' ? '#eef3fa' : '#faf2e9' } as CSSProperties}>
      <PageGraphics variant={model.id === 'pinaka' ? 'model-pinaka' : 'model-trishul'} accent={color} opacity={0.8} />
      <div className="product-landing-inner">
        <ProductPageHero name={model.name} description={model.type} image={model.image}
          eyebrow={slide.label} heading={slide.heading} body={slide.body} onBack={onBack}
          action={model.id === 'trishul'
            ? <button type="button" className="product-primary" onClick={() => trishulStrategiesRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' })}>Explore Strategies<span aria-hidden="true">↓</span></button>
            : <>
              {initializeMission && <button type="button" className="product-primary" onClick={initializeMission}>{model.id === 'pinaka' ? 'New Terminal Session' : primaryActionLabel}<span aria-hidden="true">↗</span></button>}
              <button type="button" className="product-primary product-secondary" onClick={() => savedSessionsRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' })}>Saved Terminal Sessions<span aria-hidden="true">↓</span></button>
            </>}
          footer={<><div className="product-slide-tabs" aria-label={`${model.name} overview slides`}>{model.slides.map((item, i) => <button type="button" key={item.label} onClick={() => setSlideIdx(i)} aria-label={item.label} aria-current={i === slideIdx ? 'true' : undefined} />)}</div><span className="product-slide-counter">{String(slideIdx + 1).padStart(2, '0')} / {String(model.slides.length).padStart(2, '0')}</span></>}
        />

        {model.id === 'trishul' ? <div ref={trishulStrategiesRef} style={{ scrollMarginTop: '100px' }}><TrishulInstruments /></div> : <>
        {/* ── SECTION 2: MODEL PARAMETERS ── */}
        <section className="product-model-parameters" aria-label="Model parameters">
          <h2>Model Parameters</h2>
          <div className="product-parameter-grid">
            {model.params.map(p => (
              <div key={p.label}>
                <span>{p.label}</span>
                <p>{p.value}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── SECTION 3: STATS AND TERMINAL SESSIONS ── */}
        <div className="product-panel" style={{ background: '#fff' }}>
          <div>

            {/* Tab bar */}
            <div className="product-stats-rail">
              <div style={{ display: 'flex' }}>
                {([
                  { key: 'today', label: 'Today' },
                  { key: 'week',  label: '1 Week' },
                  { key: 'month', label: '1 Month' },
                  { key: '3month', label: '3 Months' },
                  { key: 'all', label: 'All' },
                ] as const).map(tab => (
                  <button
                    key={tab.key}
                    onClick={() => setStatsTab(tab.key)}
                    style={{ height: '44px', padding: '0 18px', background: 'none', border: 'none', borderBottom: statsTab === tab.key ? `2px solid ${color}` : '2px solid transparent', fontSize: '9px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.15em', color: statsTab === tab.key ? color : 'rgba(15,23,42,0.4)', cursor: 'pointer', fontFamily: 'inherit', transition: 'all 150ms', marginBottom: '-1px' }}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                {/* User selector — always visible */}
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: '6px', border: `1px solid ${color}30`, padding: '4px 10px', background: `${color}06` }}>
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.5"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/></svg>
                  <select
                    value={statsUser}
                    onChange={e => setStatsUser(e.target.value)}
                    style={{ fontSize: '9px', fontWeight: 700, border: 'none', background: 'transparent', color: '#0f172a', fontFamily: 'JetBrains Mono, monospace', outline: 'none', cursor: 'pointer', appearance: 'none', paddingRight: '16px', minWidth: '80px' }}
                  >
                    <option value="all">All</option>
                    {(availableUsers.length > 0 ? availableUsers : (username ? [username] : [])).map(u => (
                      <option key={u} value={u}>{u}{u === username ? ' (you)' : ''}</option>
                    ))}
                  </select>
                  <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="rgba(15,23,42,0.4)" strokeWidth="2.5" style={{ pointerEvents: 'none', position: 'absolute', right: '8px' }}><path d="M6 9l6 6 6-6"/></svg>
                </div>
                {statsTab === 'today' && (
                  <input
                    type="date" value={statsDate} onChange={e => setStatsDate(e.target.value)}
                    style={{ fontSize: '9px', fontWeight: 600, border: `1px solid ${color}30`, padding: '4px 10px', color: '#0f172a', fontFamily: 'JetBrains Mono, monospace', outline: 'none', background: `${color}06`, cursor: 'pointer' }}
                  />
                )}
              </div>
            </div>

            {tradeStatsError ? (
              <div className="model-page-data-state" role="alert">Could not load Pinaka trade statistics.</div>
            ) : !tradeStats ? (
              <div className="model-page-data-state"><ActionSpinner label="Loading trade statistics" compact /></div>
            ) : (
              <dl aria-label="Pinaka actual trade performance" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', margin: 0, borderBottom: `1px solid ${color}18` }}>
                {performanceMetrics.map(({ label, value }) => (
                  <div key={label} style={{ padding: '20px 24px' }}>
                    <dt style={{ fontSize: '9px', fontWeight: 750, color: '#475569', marginBottom: '8px' }}>{label}</dt>
                    <dd style={{ margin: 0, font: '700 22px/1.25 monospace', color: '#0f172a' }}>{value}</dd>
                  </div>
                ))}
              </dl>
            )}

          </div>

          <div ref={savedSessionsRef} style={{ scrollMarginTop: '100px' }}>

            {/* Ledger header */}
            <div style={{ padding: '18px 28px', borderBottom: `1px solid ${color}18` }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span style={{ fontSize: '8px', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.3em', color, flexShrink: 0 }}>Terminal Sessions</span>

                {/* Search */}
                <div style={{ flex: 1, position: 'relative' }}>
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="rgba(15,23,42,0.35)" strokeWidth="2" style={{ position: 'absolute', left: '9px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>
                  <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search session, asset, operator..." style={{ width: '100%', height: '30px', paddingLeft: '28px', paddingRight: '10px', border: `1px solid ${color}22`, background: `${color}06`, outline: 'none', fontSize: '11px', color: '#0f172a', fontFamily: 'inherit', boxSizing: 'border-box' }} />
                </div>

                {/* Download CSV */}
                {downloadCSV && (
                  <button
                    onClick={() => downloadCSV(model.id)}
                    disabled={isDownloading || modelTradeLogs.length === 0}
                    style={{ height: '30px', padding: '0 12px', display: 'flex', alignItems: 'center', gap: '6px', border: `1px solid ${color}38`, background: `${color}08`, color, cursor: modelTradeLogs.length === 0 ? 'not-allowed' : 'pointer', fontFamily: 'inherit', fontSize: '8px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.12em', transition: 'all 150ms', opacity: isDownloading || modelTradeLogs.length === 0 ? 0.45 : 1, flexShrink: 0 }}
                    onMouseEnter={e => { if (!isDownloading && modelTradeLogs.length > 0) e.currentTarget.style.background = `${color}18`; }}
                    onMouseLeave={e => { e.currentTarget.style.background = `${color}08`; }}
                  >
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                    {isDownloading ? <ActionSpinner label="Exporting" micro /> : 'Export CSV'}
                  </button>
                )}

                <span style={{ fontSize: '9px', fontWeight: 700, fontFamily: 'monospace', color: 'rgba(15,23,42,0.35)', flexShrink: 0 }}>{filteredLogs.length} scoped / {modelTradeLogs.length} total</span>
              </div>
            </div>

            {isLoadingTradeLogs ? (
              <div className="model-page-data-state model-page-ledger-loading">
                <ActionSpinner label="Loading terminal sessions" />
              </div>
            ) : filteredLogs.length === 0 && modelTradeLogs.length === 0 ? (
              <div style={{ padding: '80px 36px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px', opacity: 0.3 }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
                <span style={{ fontSize: '9px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.2em' }}>No terminal sessions recorded yet</span>
              </div>
            ) : filteredLogs.length === 0 ? (
              <div style={{ padding: '60px 36px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', opacity: 0.4 }}>
                <span style={{ fontSize: '9px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.2em' }}>No sessions match the selected scope</span>
              </div>
            ) : (
              <div style={{ width: '100%', overflowX: 'auto', overflowY: 'hidden', scrollbarGutter: 'stable' }}>
                {/* Column headers (sortable) */}
                <div style={{ display: 'grid', gridTemplateColumns: ledgerGridTemplate, minWidth: `${ledgerMinWidth}px`, boxSizing: 'border-box', padding: '10px 28px', borderBottom: `1px solid ${color}20`, gap: '8px', background: 'transparent' }}>
                  {([
                    { key: 'name', label: 'Name' },
                    { key: 'created_by', label: 'Operator' },
                    { key: 'date', label: 'Updated' },
                    { key: 'asset', label: 'Asset' },
                    { key: 'saved', label: 'Objects' },
                    { key: 'strategies', label: 'Strategies' },
                    { key: 'events', label: 'Live Events' },
                    { key: 'drafts', label: 'Drafts' },
                    { key: 'trades', label: 'Trades' },
                    { key: '', label: '' },
                  ] as { key: string; label: string }[]).map(h => (
                    <button
                      key={h.key || 'actions'}
                      onClick={() => h.key && handleSort(h.key)}
                      style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: '4px', background: 'none', border: 'none', padding: 0, cursor: h.key ? 'pointer' : 'default', textAlign: 'left', minWidth: 0 }}
                    >
                      <span style={{ fontSize: '8px', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.18em', color: sortCol === h.key ? color : 'rgba(15,23,42,0.45)' }}>{h.label}</span>
                      {h.key && <SortIcon col={h.key} active={sortCol === h.key} dir={sortDir} />}
                      {h.key === 'name' && (
                        <span
                          role="separator"
                          aria-label="Resize name column"
                          aria-orientation="vertical"
                          title="Drag to resize · Double-click to reset"
                          onClick={event => event.stopPropagation()}
                          onDoubleClick={event => { event.stopPropagation(); setNameColumnWidth(180); }}
                          onPointerDown={event => {
                            event.preventDefault();
                            event.stopPropagation();
                            nameResizeRef.current = { startX: event.clientX, startWidth: nameColumnWidth };
                            event.currentTarget.setPointerCapture(event.pointerId);
                          }}
                          onPointerMove={event => {
                            const resize = nameResizeRef.current;
                            if (!resize) return;
                            setNameColumnWidth(Math.max(100, Math.min(520, resize.startWidth + event.clientX - resize.startX)));
                          }}
                          onPointerUp={event => {
                            nameResizeRef.current = null;
                            if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
                          }}
                          onPointerCancel={() => { nameResizeRef.current = null; }}
                          style={{ position: 'absolute', top: '-10px', right: '-5px', bottom: '-10px', width: '10px', cursor: 'col-resize', touchAction: 'none', zIndex: 2 }}
                        >
                          <span style={{ position: 'absolute', top: '3px', bottom: '3px', left: '4px', width: '1px', background: `${color}55` }} />
                        </span>
                      )}
                    </button>
                  ))}
                </div>

                {filteredLogs.map((log, rowIdx) => {
                  const isExpanded = expandedId === log.id;
                  const summary = getSessionSummary(log);

                  return (
                    <div key={log.id}>
                      {/* Main row */}
                      <div
                        onClick={() => setExpandedId(isExpanded ? null : log.id)}
                        style={{ display: 'grid', gridTemplateColumns: ledgerGridTemplate, minWidth: `${ledgerMinWidth}px`, boxSizing: 'border-box', padding: '13px 28px', borderBottom: `1px solid ${color}0e`, gap: '8px', alignItems: 'center', background: 'transparent', cursor: 'pointer' }}
                        onMouseEnter={e => { if (!isExpanded) e.currentTarget.style.background = `${color}16`; }}
                        onMouseLeave={e => { if (!isExpanded) e.currentTarget.style.background = LEDGER_BG; }}
                      >
                        <span style={{ fontSize: '10px', fontWeight: 700, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={log.name || '—'}>{log.name || '—'}</span>
                        <span style={{ fontSize: '10px', fontWeight: 700, fontFamily: 'monospace', color: '#475569', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={getLogOperator(log) || '—'}>{getLogOperator(log) || '—'}</span>
                        <span style={{ fontSize: '11px', fontWeight: 600, color: '#334155', fontFamily: 'monospace' }}>{fmtDate(summary.updated_at || log.timestamp)}</span>
                        <span style={{ fontSize: '11px', fontWeight: 700, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={getLogAsset(log) || '—'}>{getLogAsset(log) || '—'}</span>
                        <span style={{ fontSize: '11px', fontWeight: 800, fontFamily: 'monospace', color }}>{log.session_summary?.market_object_count ?? '—'}</span>
                        <span style={{ fontSize: '11px', fontWeight: 800, fontFamily: 'monospace', color: '#475569' }}>{summary.strategy_count}</span>
                        <span style={{ fontSize: '11px', fontWeight: 800, fontFamily: 'monospace', color: '#475569' }}>{summary.live_event_count}</span>
                        <span style={{ fontSize: '11px', fontWeight: 800, fontFamily: 'monospace', color: '#475569' }}>{summary.draft_trade_count}</span>
                        <span style={{ fontSize: '11px', fontWeight: 800, fontFamily: 'monospace', color: summary.committed_trade_count > 0 ? '#059669' : '#64748b' }}>{summary.committed_trade_count}</span>

                        {/* Action buttons */}
                        <div onClick={e => e.stopPropagation()} style={{ display: 'flex', alignItems: 'center', gap: '6px', justifyContent: 'flex-end' }}>
                          {/* Resume */}
                          <button
                            onClick={() => resumeSession(log)}
                            style={{ height: '22px', padding: '0 8px', fontSize: '8px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em', border: '1px solid rgba(16,185,129,0.5)', background: 'rgba(16,185,129,0.08)', color: '#059669', cursor: 'pointer', fontFamily: 'inherit', transition: 'all 150ms' }}
                            onMouseEnter={e => { e.currentTarget.style.background = 'rgba(16,185,129,0.18)'; }}
                            onMouseLeave={e => { e.currentTarget.style.background = 'rgba(16,185,129,0.08)'; }}
                          >
                            Resume
                          </button>
                          {/* Delete */}
                          {deleteTradeLog && (
                            <button
                              onClick={() => deleteTradeLog(log.id)}
                              title="Delete"
                              style={{ width: '22px', height: '22px', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid rgba(239,68,68,0.3)', background: 'rgba(239,68,68,0.06)', color: '#ef4444', cursor: 'pointer', transition: 'all 150ms', flexShrink: 0 }}
                              onMouseEnter={e => { e.currentTarget.style.background = '#ef4444'; e.currentTarget.style.color = '#ffffff'; }}
                              onMouseLeave={e => { e.currentTarget.style.background = 'rgba(239,68,68,0.06)'; e.currentTarget.style.color = '#ef4444'; }}
                            >
                              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Expanded detail row */}
                      {isExpanded && (
                        <div style={{ minWidth: `${ledgerMinWidth}px`, boxSizing: 'border-box', padding: '16px 28px 20px 31px', borderBottom: `1px solid ${color}15`, background: 'transparent', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px 24px' }}>
                          {[
                            { label: 'Session Name', value: log.name || '—' },
                            { label: 'Session ID', value: String(log.id) },
                            { label: 'Model', value: log.model_id || model.id },
                            { label: 'Operator', value: getLogOperator(log) || '—' },
                            { label: 'Schema', value: summary.schema_version },
                            { label: 'State Revision', value: String(summary.state_revision) },
                            { label: 'Market Objects', value: log.session_summary?.market_object_count ?? '—' },
                            { label: 'Relationships', value: log.session_summary?.relationship_count ?? '—' },
                            { label: 'Setups', value: log.session_summary?.setup_count ?? '—' },
                            { label: 'Position Cards', value: log.session_summary?.position_count ?? '—' },
                            { label: 'Selected Strategies', value: String(summary.strategy_count) },
                            { label: 'Live Events', value: String(summary.live_event_count) },
                            { label: 'Maya Events', value: String(summary.maya_event_count) },
                            { label: 'Trade Drafts', value: String(summary.draft_trade_count) },
                            { label: 'Committed Trades', value: String(summary.committed_trade_count) },
                            { label: 'Created At', value: log.timestamp || '—' },
                            { label: 'Updated At', value: summary.updated_at || '—' },
                          ].map(item => (
                            <div key={item.label}>
                              <div style={{ fontSize: '8px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.15em', color: 'rgba(15,23,42,0.45)', marginBottom: '4px' }}>{item.label}</div>
                              <div style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a' }}>{item.value}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        </>}
      </div>
      <Footer accentColor={color} />
    </div>
  );
}
