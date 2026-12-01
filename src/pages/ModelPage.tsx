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

  const [dailyStats, setDailyStats]     = useState<Record<string, any> | null>(null);
  const [rangeStats, setRangeStats]     = useState<Record<string, any> | null>(null);
  const [statsTab, setStatsTab]         = useState<'today' | 'week' | 'month' | '3month' | 'all'>('all');
  const [statsDate, setStatsDate]       = useState(new Date().toISOString().slice(0, 10));
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsUser, setStatsUser]       = useState('');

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

  useEffect(() => {
    if (model.id === 'trishul') return;
    const target = statsUser || username;
    if (!target) return;
    const controller = new AbortController();
    let current = true;
    setStatsLoading(true);
    const rangeKey = statsTab === 'today' ? 'week' : statsTab;
    const headers = getAuthHeaders();
    Promise.all([
      fetch(`${API_BASE}/api/stats/daily?model_id=${model.id}&username=${encodeURIComponent(target)}&date=${statsDate}`, { headers, signal: controller.signal }).then(r => r.json()),
      fetch(`${API_BASE}/api/stats/range?model_id=${model.id}&username=${encodeURIComponent(target)}&range=${rangeKey}`, { headers, signal: controller.signal }).then(r => r.json()),
    ]).then(([daily, range]) => {
      if (!current) return;
      if (String(daily?.model_id || '').toLowerCase() === model.id.toLowerCase()) setDailyStats(daily);
      if (String(range?.model_id || '').toLowerCase() === model.id.toLowerCase()) setRangeStats(range);
    }).catch(error => {
      if (error?.name !== 'AbortError') console.error(error);
    }).finally(() => {
      if (current) setStatsLoading(false);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [model.id, statsUser, username, statsDate, statsTab, getAuthHeaders]);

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

  const getSessionCommand = (log: TradeLog) => String(log.phase6?.command || log.session_state?.finalCommand || '—');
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

  const filteredLogs = modelTradeLogs
    .filter(l => {
      if (search) {
        const s = search.toLowerCase();
        const asset = getLogAsset(l).toLowerCase();
        const summary = getSessionSummary(l);
        const creator = getLogOperator(l).toLowerCase();
        if (!asset.includes(s) && !creator.includes(s) && !summary.schema_version.toLowerCase().includes(s) && !fmtDate(summary.updated_at || l.timestamp).toLowerCase().includes(s) && !(l.name || '').toLowerCase().includes(s)) return false;
      }
      const selectedUser = statsUser || username;
      if (selectedUser && selectedUser !== 'all') {
        const creator = getLogOperator(l).toLowerCase();
        if (creator !== selectedUser.toLowerCase()) return false;
      }
      if (!isWithinSelectedRange(l.timestamp)) return false;
      return true;
    })
    .sort((a, b) => {
      let va: string | number = 0, vb: string | number = 0;
      if (sortCol === 'date') { va = new Date(getSessionSummary(a).updated_at || a.timestamp).getTime(); vb = new Date(getSessionSummary(b).updated_at || b.timestamp).getTime(); }
      else if (sortCol === 'asset') { va = getLogAsset(a); vb = getLogAsset(b); }
      else if (sortCol === 'saved') { va = getSessionSummary(a).saved_record_count; vb = getSessionSummary(b).saved_record_count; }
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

  const commandCounts = modelTradeLogs.reduce<Record<string, number>>((counts, log) => {
    const command = getSessionCommand(log).toUpperCase();
    if (command !== '—') counts[command] = (counts[command] || 0) + 1;
    return counts;
  }, {});
  const commandEntries = Object.entries(commandCounts).sort((a, b) => b[1] - a[1]);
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
                {statsTab !== 'today' && rangeStats && (
                  <span style={{ fontSize: '9px', fontWeight: 600, fontFamily: 'monospace', color: 'rgba(15,23,42,0.3)' }}>{rangeStats.from_date} → {rangeStats.to_date}</span>
                )}
              </div>
            </div>

            {/* TODAY content */}
            {statsTab === 'today' && (
              !dailyStats ? (
                <div className="model-page-data-state">
                  {statsLoading ? <ActionSpinner label="Loading analytics" compact /> : <span>No data</span>}
                </div>
              ) : (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', borderBottom: `1px solid ${color}18` }}>
                    {[
                      { label: 'Sessions',  value: String(dailyStats.total ?? '—') },
                      { label: 'Open',      value: String(dailyStats.open  ?? '—'), color: '#f59e0b' },
                      { label: 'Closed',    value: String(dailyStats.closed ?? '—') },
                      { label: 'Wins',      value: String(dailyStats.wins  ?? '—'), color: '#10b981' },
                      { label: 'Losses',    value: String(dailyStats.losses ?? '—'), color: '#ef4444' },
                      { label: 'Win Rate',  value: dailyStats.win_rate !== null ? `${dailyStats.win_rate}%` : '—', color },
                    ].map((s, i, arr) => (
                      <div key={s.label} style={{ padding: '24px 28px', borderRight: i < arr.length - 1 ? `1px solid ${color}18` : 'none' }}>
                        <div style={{ fontSize: '8px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.2em', color: 'rgba(15,23,42,0.45)', marginBottom: '10px' }}>{s.label}</div>
                        <div style={{ fontSize: '36px', fontWeight: 950, color: s.color || (s.value === '—' ? 'rgba(15,23,42,0.2)' : '#0f172a'), letterSpacing: '-0.04em', lineHeight: 1, fontFamily: 'monospace' }}>{s.value}</div>
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', borderBottom: `1px solid ${color}18` }}>
                    <div style={{ padding: '20px 28px', borderRight: `1px solid ${color}18` }}>
                      <div style={{ fontSize: '8px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.18em', color: 'rgba(15,23,42,0.45)', marginBottom: '8px' }}>Total P&L</div>
                      <div style={{ fontSize: '28px', fontWeight: 950, fontFamily: 'monospace', letterSpacing: '-0.03em', color: dailyStats.total_pnl === null ? 'rgba(15,23,42,0.2)' : dailyStats.total_pnl >= 0 ? '#10b981' : '#ef4444' }}>
                        {dailyStats.total_pnl === null ? '—' : dailyStats.total_pnl >= 0 ? `+₹${dailyStats.total_pnl.toFixed(0)}` : `-₹${Math.abs(dailyStats.total_pnl).toFixed(0)}`}
                      </div>
                    </div>
                    <div style={{ padding: '20px 28px', borderRight: `1px solid ${color}18` }}>
                      <div style={{ fontSize: '8px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.18em', color: 'rgba(15,23,42,0.45)', marginBottom: '8px' }}>Best Trade</div>
                      <div style={{ fontSize: '20px', fontWeight: 900, fontFamily: 'monospace', color: '#10b981' }}>{dailyStats.best_trade ? `+₹${Number(dailyStats.best_trade.pnl).toFixed(0)}` : '—'}</div>
                      {dailyStats.best_trade?.name && <div style={{ fontSize: '10px', color: 'rgba(15,23,42,0.4)', marginTop: '3px' }}>{dailyStats.best_trade.name}</div>}
                    </div>
                    <div style={{ padding: '20px 28px' }}>
                      <div style={{ fontSize: '8px', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.18em', color: '#f59e0b', marginBottom: '8px' }}>Open Positions</div>
                      {dailyStats.open_trades?.length > 0 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          {dailyStats.open_trades.map((t: any) => (
                            <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <div style={{ width: '4px', height: '4px', borderRadius: '50%', background: '#f59e0b', flexShrink: 0 }} />
                              <span style={{ fontSize: '11px', fontWeight: 700, color: '#0f172a' }}>{t.asset || '—'}</span>
                              {t.weapon && <span style={{ fontSize: '9px', fontWeight: 800, color, textTransform: 'uppercase' }}>{t.weapon}</span>}
                              {t.direction && <span style={{ fontSize: '9px', color: 'rgba(15,23,42,0.4)', textTransform: 'uppercase' }}>{t.direction}</span>}
                            </div>
                          ))}
                        </div>
                      ) : <span style={{ fontSize: '10px', color: 'rgba(15,23,42,0.3)', fontStyle: 'italic' }}>None</span>}
                    </div>
                  </div>
                </>
              )
            )}

            {/* RANGE content */}
            {statsTab !== 'today' && (
              !rangeStats ? (
                <div className="model-page-data-state">
                  {statsLoading ? <ActionSpinner label="Loading analytics" compact /> : <span>No data</span>}
                </div>
              ) : (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', borderBottom: `1px solid ${color}18` }}>
                    {[
                      { label: 'Total',         value: String(rangeStats.total ?? '—') },
                      { label: 'Win Rate',       value: rangeStats.win_rate !== null ? `${rangeStats.win_rate}%` : '—', color },
                      { label: 'Total P&L',      value: rangeStats.total_pnl !== null ? (rangeStats.total_pnl >= 0 ? `+₹${Number(rangeStats.total_pnl).toFixed(0)}` : `-₹${Math.abs(rangeStats.total_pnl).toFixed(0)}`) : '—', color: rangeStats.total_pnl !== null ? (rangeStats.total_pnl >= 0 ? '#10b981' : '#ef4444') : undefined },
                      { label: 'Profit Factor',  value: rangeStats.profit_factor !== null ? String(rangeStats.profit_factor) : '—', color: (rangeStats.profit_factor ?? 0) >= 1 ? '#10b981' : '#ef4444' },
                      { label: 'Streak',         value: rangeStats.streak === 0 ? '—' : rangeStats.streak > 0 ? `${rangeStats.streak}W` : `${Math.abs(rangeStats.streak)}L`, color: rangeStats.streak > 0 ? '#10b981' : rangeStats.streak < 0 ? '#ef4444' : '#94a3b8' },
                    ].map((s, i, arr) => (
                      <div key={s.label} style={{ padding: '24px 28px', borderRight: i < arr.length - 1 ? `1px solid ${color}18` : 'none' }}>
                        <div style={{ fontSize: '8px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.2em', color: 'rgba(15,23,42,0.45)', marginBottom: '10px' }}>{s.label}</div>
                        <div style={{ fontSize: '36px', fontWeight: 950, color: s.color || (s.value === '—' ? 'rgba(15,23,42,0.2)' : '#0f172a'), letterSpacing: '-0.04em', lineHeight: 1, fontFamily: 'monospace' }}>{s.value}</div>
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', borderBottom: `1px solid ${color}18` }}>
                    {[
                      { label: 'Avg Win',    value: rangeStats.avg_win    !== null ? `₹${Number(rangeStats.avg_win).toFixed(0)}`    : '—', color: '#10b981' },
                      { label: 'Avg Loss',   value: rangeStats.avg_loss   !== null ? `₹${Number(rangeStats.avg_loss).toFixed(0)}`   : '—', color: '#ef4444' },
                      { label: 'Expectancy', value: rangeStats.expectancy !== null ? `₹${Number(rangeStats.expectancy).toFixed(0)}` : '—', color: (rangeStats.expectancy ?? 0) >= 0 ? '#10b981' : '#ef4444' },
                      { label: 'Open Now',   value: String(rangeStats.open ?? '—'), color: '#f59e0b' },
                    ].map((s, i, arr) => (
                      <div key={s.label} style={{ padding: '20px 28px', borderRight: i < arr.length - 1 ? `1px solid ${color}18` : 'none' }}>
                        <div style={{ fontSize: '8px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.18em', color: 'rgba(15,23,42,0.45)', marginBottom: '8px' }}>{s.label}</div>
                        <div style={{ fontSize: '28px', fontWeight: 950, fontFamily: 'monospace', letterSpacing: '-0.03em', color: s.color || (s.value === '—' ? 'rgba(15,23,42,0.2)' : '#0f172a') }}>{s.value}</div>
                      </div>
                    ))}
                  </div>
                </>
              )
            )}

            {/* Session command summary */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr', borderBottom: `1px solid ${color}20` }}>
              <div style={{ padding: '24px 28px', borderRight: `1px solid ${color}20` }}>
                <div style={{ fontSize: '8px', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.25em', color, marginBottom: '16px' }}>Command Distribution</div>
                {commandEntries.length === 0 ? (
                  <span style={{ fontSize: '11px', color: 'rgba(15,23,42,0.3)', fontStyle: 'italic' }}>No data yet</span>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {commandEntries.map(([cmd, total]) => {
                      const pct = modelTradeLogs.length > 0 ? Math.round((total / modelTradeLogs.length) * 100) : 0;
                      return (
                        <div key={cmd} style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <span style={{ fontSize: '10px', fontWeight: 900, letterSpacing: '0.12em', color: '#0f172a', minWidth: '110px', textTransform: 'uppercase' }}>{cmd}</span>
                          <div style={{ flex: 1, height: '4px', background: `${color}20`, borderRadius: '2px', overflow: 'hidden' }}>
                            <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: '2px', transition: 'width 600ms ease' }} />
                          </div>
                          <span style={{ fontSize: '11px', fontWeight: 700, fontFamily: 'monospace', color: '#0f172a', minWidth: '72px', textAlign: 'right' }}>{total} <span style={{ fontSize: '9px', color: 'rgba(15,23,42,0.4)', fontWeight: 600 }}>sessions</span></span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>


            </div>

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
                    { key: 'saved', label: 'Saved Data' },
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
                        <span style={{ fontSize: '11px', fontWeight: 800, fontFamily: 'monospace', color }}>{summary.saved_record_count}</span>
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
                            { label: 'Saved Data Records', value: String(summary.saved_record_count) },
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
