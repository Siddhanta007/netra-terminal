import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useNetraUtils } from '@/hooks/useNetraUtils';
import { PageLoadingSpinner } from '@/components/UI/LoadingSpinners';
import { AmyaService } from './service';
import type { AmyaFormulation, AmyaOverview, AmyaRun } from './types';
import './amya.css';

type View = 'data' | 'strategies' | 'runs';

const EMPTY_CONTRACT = (asset = '', timeframe = '') => ({
  strategy_id: '', variant_id: 'BASE',
  name: '', version: '0.1', asset, timeframe, status: 'draft',
  rules: {entry: {long: null, short: null}, exit: {long: null, short: null}},
  risk: {max_holding_bars: 0},
  execution: {signal_on: 'close', fill_on: 'next_open'},
  costs: {commission_bps: 0, slippage_bps: 0},
});

const compactDate = (value: string) => new Date(value).toLocaleDateString(undefined, {day: '2-digit', month: 'short', year: 'numeric'});
const formatMetric = (key: string, value: number | null) => value == null ? '—' : `${Number(value).toLocaleString(undefined, {maximumFractionDigits: 2})}${key.includes('pct') ? '%' : ''}`;

function EquityChart({run}: {run: AmyaRun}) {
  const values = run.equity_curve.map(point => point.equity);
  if (values.length < 2) return <div className="amya-chart-empty">A curve appears after the first closed trade.</div>;
  const min = Math.min(...values), max = Math.max(...values), span = max - min || 1;
  const points = values.map((value, index) => `${(index / (values.length - 1)) * 100},${94 - ((value - min) / span) * 86}`).join(' ');
  return <svg className="amya-equity-chart" viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="Equity curve"><polyline points={points} /></svg>;
}

export default function AmyaTerminal() {
  const navigate = useNavigate();
  const {getAuthHeaders, showToast} = useNetraUtils();
  const service = useMemo(() => new AmyaService(getAuthHeaders), [getAuthHeaders]);
  const uploadRef = useRef<HTMLInputElement>(null);
  const [overview, setOverview] = useState<AmyaOverview | null>(null);
  const [view, setView] = useState<View>('data');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [datasetAsset, setDatasetAsset] = useState('');
  const [inspectedDatasetId, setInspectedDatasetId] = useState('');
  const [contractOpen, setContractOpen] = useState(false);
  const [contractText, setContractText] = useState(JSON.stringify(EMPTY_CONTRACT(), null, 2));
  const [editingFormulation, setEditingFormulation] = useState<AmyaFormulation | null>(null);
  const [datasetId, setDatasetId] = useState('');
  const [formulationId, setFormulationId] = useState('');
  const [capital, setCapital] = useState(100000);
  const [activeRun, setActiveRun] = useState<AmyaRun | null>(null);

  const reload = useCallback(async (signal?: AbortSignal) => {
    setError('');
    try {
      const next = await service.overview(signal);
      setOverview(next);
      setDatasetId(current => current || next.datasets[0]?.id || '');
      const executable = next.formulations.find(item => item.status === 'executable');
      setFormulationId(current => current || executable?.id || '');
    } catch (reason) {
      if ((reason as Error).name !== 'AbortError') setError((reason as Error).message);
    }
  }, [service]);

  useEffect(() => {
    const controller = new AbortController();
    reload(controller.signal);
    return () => controller.abort();
  }, [reload]);

  const upload = async (file?: File) => {
    if (!file) return;
    setBusy('upload');
    try { await service.uploadDataset(file, datasetAsset.trim()); await reload(); showToast('OHLCV dataset validated'); }
    catch (reason) { showToast((reason as Error).message, 'error'); }
    finally { setBusy(''); if (uploadRef.current) uploadRef.current.value = ''; }
  };

  const startContract = () => {
    const dataset = overview?.datasets.find(item => item.id === datasetId) || overview?.datasets[0];
    setEditingFormulation(null); setContractOpen(true);
    setContractText(JSON.stringify(EMPTY_CONTRACT(dataset?.asset || '', dataset?.timeframe || ''), null, 2));
  };

  const editContract = (formulation: AmyaFormulation) => {
    setEditingFormulation(formulation); setContractOpen(true); setContractText(JSON.stringify(formulation, null, 2));
  };

  const saveContract = async () => {
    setBusy('contract');
    try {
      const parsed = JSON.parse(contractText) as Record<string, unknown>;
      delete parsed.id; delete parsed.created_at; delete parsed.updated_at;
      const saved = await service.saveFormulation(parsed, editingFormulation?.id);
      await reload(); setEditingFormulation(saved); showToast(`Formulation ${saved.status}`);
    } catch (reason) { showToast((reason as Error).message, 'error'); }
    finally { setBusy(''); }
  };

  const execute = async () => {
    if (!datasetId || !formulationId) return;
    setBusy('run');
    try {
      const run = await service.run(datasetId, formulationId, capital);
      setActiveRun(run); await reload(); showToast('Backtest completed');
    } catch (reason) { showToast((reason as Error).message, 'error'); }
    finally { setBusy(''); }
  };

  if (!overview && !error) return <div className="amya-loading"><PageLoadingSpinner label="Loading backtesting engine" /></div>;

  const formulations = overview?.formulations || [];
  const executable = formulations.filter(item => item.status === 'executable');
  const inspectedDataset = overview?.datasets.find(item => item.id === inspectedDatasetId);

  return (
    <section className="amya-shell">
      <nav className="amya-nav" aria-label="Backtesting workspace">
        {(['data', 'strategies', 'runs'] as View[]).map(item => <button key={item} className={view === item ? 'active' : ''} onClick={() => setView(item)}>{item}<b>{item === 'data' ? overview?.datasets.length : item === 'strategies' ? formulations.length : overview?.runs.length}</b></button>)}
        <button className="amya-terminal-close" onClick={() => navigate('/tools/backtesting')} aria-label="Close backtesting terminal" title="Close terminal">×</button>
      </nav>
      {error && <div className="amya-error">{error}<button onClick={() => reload()}>Retry</button></div>}

      <main className="amya-workspace">
        {view === 'data' && <>
          <div className="amya-section-heading"><div><span>01 / MARKET DATA</span><h2>Validated OHLCV datasets</h2><p>CSV requires datetime, open, high, low and close. Volume may be omitted.</p></div><div className="amya-import-controls"><label>INSTRUMENT / SYMBOL<input value={datasetAsset} onChange={event => setDatasetAsset(event.target.value)} placeholder="Optional — filename used if blank" /></label><button className="amya-primary" onClick={() => uploadRef.current?.click()} disabled={!!busy}>{busy === 'upload' ? 'VALIDATING…' : 'IMPORT CSV'}</button></div><input ref={uploadRef} hidden type="file" accept=".csv,text/csv" onChange={event => upload(event.target.files?.[0])} /></div>
          <div className="amya-table">
            <div className="amya-table-row amya-table-head"><span>Dataset</span><span>Interval</span><span>Coverage</span><span>Rows</span><span>Status</span><span /></div>
            {overview?.datasets.map(item => <div className="amya-table-row" key={item.id}><strong>{item.asset}<small>{item.name}</small></strong><span>{item.timeframe}</span><span>{compactDate(item.start)} — {compactDate(item.end)}</span><span>{item.rows.toLocaleString()}</span><span className="amya-ok">VALIDATED</span><div className="amya-row-actions"><button onClick={() => setInspectedDatasetId(current => current === item.id ? '' : item.id)}>EDA</button><button className="amya-icon" aria-label={`Delete ${item.name}`} onClick={async () => { await service.deleteDataset(item.id); await reload(); }}>×</button></div></div>)}
            {!overview?.datasets.length && <div className="amya-empty"><strong>No data registered</strong><p>Import any chronological OHLCV CSV. The engine creates a normalized working copy and a diagnostic profile before allowing a run.</p></div>}
          </div>
          {inspectedDataset?.eda && <section className="amya-eda"><div className="amya-section-heading compact"><div><span>DATA PROFILE / {inspectedDataset.asset}</span><h2>Import diagnostics</h2></div><b>NO IMPUTATION · NO PRICE ADJUSTMENT</b></div><div className="amya-eda-grid"><div><h3>Quality</h3>{Object.entries(inspectedDataset.eda.quality).map(([key, value]) => <p key={key}><span>{key.replaceAll('_', ' ')}</span><strong>{value.toLocaleString()}</strong></p>)}</div><div><h3>Price & returns</h3>{Object.entries(inspectedDataset.eda.price).map(([key, value]) => <p key={key}><span>{key.replaceAll('_', ' ')}</span><strong>{value.toLocaleString()}</strong></p>)}</div><div><h3>Volume</h3><p><span>available</span><strong>{inspectedDataset.eda.volume.available ? 'YES' : 'NO'}</strong></p><p><span>non-zero rows</span><strong>{inspectedDataset.eda.volume.non_zero_rows.toLocaleString()}</strong></p><p><span>mean</span><strong>{inspectedDataset.eda.volume.mean?.toLocaleString() || '—'}</strong></p></div></div><ul>{inspectedDataset.eda.normalization.map(item => <li key={item}>{item}</li>)}</ul></section>}
          {inspectedDataset && !inspectedDataset.eda && <div className="amya-empty"><strong>Diagnostics unavailable</strong><p>This dataset predates the EDA pipeline. Re-import it to generate a profile.</p></div>}
        </>}

        {view === 'strategies' && <div className="amya-strategy-layout">
          <div className="amya-library"><div className="amya-section-heading compact"><div><span>02 / NUMERICAL STRATEGIES</span><h2>Executable definitions only</h2></div><button className="amya-primary" onClick={startContract}>NEW STRATEGY</button></div>
            {!formulations.length && <div className="amya-empty tall"><strong>No executable strategy defined</strong><p>A strategy appears here only after it has a numerical contract. Qualitative Pinaka playbooks are intentionally excluded.</p></div>}
            {formulations.map(item => <article className={`amya-strategy ${editingFormulation?.id === item.id ? 'selected' : ''}`} key={item.id} onClick={() => editContract(item)}><div className="amya-strategy-title"><span>{item.strategy_id}</span><h3>{item.name}</h3><i className={item.status}>{item.status}</i></div><p>{item.asset} · {item.timeframe} · {item.variant_id}</p></article>)}
          </div>
          <aside className="amya-contract"><div className="amya-section-heading compact"><div><span>MATHEMATICAL CONTRACT</span><h2>{editingFormulation ? `${editingFormulation.strategy_id} / ${editingFormulation.variant_id}` : contractOpen ? 'New numerical strategy' : 'Nothing selected'}</h2></div>{contractOpen && <button className="amya-primary" onClick={saveContract} disabled={!!busy}>{busy === 'contract' ? 'CHECKING…' : 'SAVE CONTRACT'}</button>}</div>
            {contractOpen ? <><div className="amya-contract-note"><b>DRAFT</b> stores incomplete work. <b>EXECUTABLE</b> is accepted only after the numerical entry rules validate.</div><textarea spellCheck={false} value={contractText} onChange={event => setContractText(event.target.value)} /></> : <div className="amya-empty tall"><strong>No mathematical contract selected</strong><p>Create a numerical strategy or open a saved one. Nothing from the theoretical Pinaka library is treated as executable here.</p></div>}
          </aside>
        </div>}

        {view === 'runs' && <>
          <div className="amya-runbar"><label>DATASET<select value={datasetId} onChange={event => setDatasetId(event.target.value)}><option value="">Select validated data</option>{overview?.datasets.map(item => <option key={item.id} value={item.id}>{item.name} · {item.timeframe}</option>)}</select></label><label>FORMULATION<select value={formulationId} onChange={event => setFormulationId(event.target.value)}><option value="">Select executable strategy</option>{executable.map(item => <option key={item.id} value={item.id}>{item.strategy_id} / {item.variant_id} · {item.timeframe}</option>)}</select></label><label>CAPITAL<input type="number" min="1" value={capital} onChange={event => setCapital(Number(event.target.value))} /></label><button className="amya-run" onClick={execute} disabled={!datasetId || !formulationId || !!busy}>{busy === 'run' ? 'RUNNING…' : 'RUN BACKTEST'}</button></div>
          {!activeRun ? <div className="amya-empty run-empty"><strong>No completed experiment</strong><p>A run needs one validated dataset and one executable mathematical formulation.</p></div> : <div className="amya-results"><div className="amya-result-heading"><div><span>RUN / {activeRun.id}</span><h2>{activeRun.strategy_name}</h2><p>{activeRun.asset} · {activeRun.dataset_name} · {activeRun.timeframe}</p></div><span>{new Date(activeRun.created_at).toLocaleString()}</span></div><div className="amya-metrics">{['trades','win_rate_pct','total_return_pct','max_drawdown_pct','profit_factor','expectancy_pct','exposure_pct'].map(key => <div key={key}><span>{key.replaceAll('_', ' ')}</span><strong>{formatMetric(key, activeRun.metrics[key])}</strong></div>)}</div><div className="amya-chart-panel"><h3>Equity curve</h3><EquityChart run={activeRun} /></div><div className="amya-ledger"><h3>Trade ledger</h3><div className="amya-table"><div className="amya-trade-row amya-table-head"><span>Side</span><span>Entry</span><span>Exit</span><span>Bars</span><span>Return</span><span>Reason</span></div>{activeRun.trades.map((trade, index) => <div className="amya-trade-row" key={index}><strong>{String(trade.side)}</strong><span>{String(trade.entry_time)}</span><span>{String(trade.exit_time)}</span><span>{String(trade.bars_held)}</span><span>{String(trade.return_pct)}%</span><span>{String(trade.exit_reason)}</span></div>)}</div></div></div>}
          {!!overview?.runs.length && <div className="amya-run-history"><h3>Previous runs</h3>{overview.runs.map(run => <button key={run.id} onClick={async () => { setBusy(`run:${run.id}`); try { setActiveRun(await service.getRun(run.id)); } catch (reason) { showToast((reason as Error).message, 'error'); } finally { setBusy(''); } }}><span>{run.strategy_name}</span><small>{busy === `run:${run.id}` ? 'Loading…' : compactDate(run.created_at)}</small><b>{formatMetric('total_return_pct', run.metrics.total_return_pct)}</b></button>)}</div>}
        </>}
      </main>
    </section>
  );
}
