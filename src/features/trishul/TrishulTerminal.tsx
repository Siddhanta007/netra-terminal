import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useNetraUtils } from '@/hooks/useNetraUtils';
import { useNetra } from '@/context/NetraContext';
import { ActionSpinner } from '@/components/UI/LoadingSpinners';
import { createTrishulService } from './service';
import { PublicationDialog } from './components/ResearchDialogs';
import TrishulMaya from './TrishulMaya';
import ResearchRegistry from './ResearchRegistry';
import { PositionCardWorkspace } from '@/features/trades';
import type { InstrumentWorkspace } from './types';
import './trishul.css';

const human = (value: string) => value.replace(/_/g, ' ').toLowerCase();
const money = (value: string | null | undefined) => value == null ? '—' : Number(value).toLocaleString('en-IN', { maximumFractionDigits: 2 });

export default function TrishulTerminal() {
  const [params] = useSearchParams();
  return params.get('view') === 'registry' ? <ResearchRegistry /> : <InstrumentTerminal key={params.get('instrument') || 'nifty50'} />;
}

function InstrumentTerminal() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const instrumentId = params.get('instrument') || 'nifty50';
  const { getAuthHeaders } = useNetraUtils();
  const { session, setIsAiPaneOpen } = useNetra();
  const service = useMemo(() => createTrishulService(getAuthHeaders), [getAuthHeaders]);
  const [data, setData] = useState<InstrumentWorkspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [register, setRegister] = useState(false);
  const [leftWidth, setLeftWidth] = useState(50);
  const split = useRef<HTMLDivElement>(null);
  const readOnly = session?.userName?.toLowerCase() === 'demo';
  const selected = data?.packages.find(item => item.id === (params.get('package') || data.selection.package_id)) || data?.packages[0];
  const output = data?.outputs.find(item => item.package_id === selected?.id);
  const decision = data?.decisions.find(item => item.package_id === selected?.id);
  useEffect(() => { setIsAiPaneOpen(false); }, [setIsAiPaneOpen]);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    service.instrument(instrumentId, controller.signal).then(result => {
      if (!controller.signal.aborted) setData(result);
    }).catch(cause => { if (!controller.signal.aborted) setError(cause.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [instrumentId, service, refresh]);
  const selectPackage = (id: string) => {
    setParams({ instrument: instrumentId, package: id }, { replace: true });
    if (!readOnly) void service.selectPackage(instrumentId, id).catch(cause => setError(`Selection could not be preserved: ${cause.message}`));
  };
  const resize = (clientX: number) => {
    const rect = split.current?.getBoundingClientRect();
    if (rect) setLeftWidth(Math.min(72, Math.max(30, (clientX - rect.left) / rect.width * 100)));
  };
  return <div className="trishul-terminal tri-instrument-terminal">
    <header className="tri-topbar"><div className="tri-brand"><strong>TRISHUL</strong><span>{data?.instrument.name || 'Instrument workspace'}</span></div><div className="tri-top-actions">
      {loading && data && <ActionSpinner compact label="Refreshing" />}
      <button type="button" className="tri-button" onClick={() => setParams({ instrument: instrumentId, view: 'registry' })}>Notebook registry</button>
      <button type="button" className="tri-button" onClick={() => setRefresh(value => value + 1)} disabled={loading}>Refresh</button>
      <button type="button" className="tri-icon-button tri-close" title="Back to Trishul" aria-label="Close terminal" onClick={() => navigate('/products/trishul')}>×</button>
    </div></header>
    {!data ? <div className="tri-loading">{error ? <p className="tri-error" role="alert">{error} <button className="tri-button" onClick={() => setRefresh(value => value + 1)}>Retry</button></p> : <ActionSpinner label="Loading instrument workspace" />}</div> : <>
      {error && <p className="tri-workspace-error" role="alert">{error} <button onClick={() => setRefresh(value => value + 1)}>Retry</button></p>}
      <div ref={split} className="tri-instrument-split" style={{ gridTemplateColumns: `minmax(0, ${leftWidth}fr) 8px minmax(0, ${100 - leftWidth}fr)` }}>
        <main className="tri-instrument-control">
          <section className="tri-market-overview"><header><div><span className="tri-eyebrow">Market assessments</span><h1>{data.instrument.name}<small>{data.instrument.timeframe}</small></h1></div><span className="tri-runtime-status">{human(output?.runtime_status || 'UNAVAILABLE')}</span></header>
            <p className="tri-source-label">Source: {selected?.name || 'No package'} · v{selected?.version || '—'}</p>
            <div className="tri-assessments">{(selected?.components || []).filter(component => component.stage === 'assessment').map(component => {
              const reading = output?.components.find(item => item.id === component.id);
              const values = Object.entries(reading?.values || {}).filter(([, value]) => value != null);
              return <div key={component.id}><span>{component.name}</span>{values.length ? <dl>{values.map(([field, value]) => <div key={field}><dt>{human(field)}</dt><dd>{String(value)}</dd></div>)}</dl> : <strong>Awaiting model</strong>}<small>{component.purpose}</small></div>;
            })}</div>
          </section>
          <section className="tri-instrument-section"><header><div><span className="tri-eyebrow">01 · Strategy packages</span><h2>Strategy and model outputs</h2></div><button type="button" className="tri-button" disabled={readOnly} onClick={() => setRegister(true)}>+ Register package</button></header>
            <div className="tri-package-selector" role="tablist" aria-label="Instrument strategy packages">{data.packages.map(item => <button type="button" role="tab" aria-selected={selected?.id === item.id} className={selected?.id === item.id ? 'is-selected' : ''} key={item.id} onClick={() => selectPackage(item.id)}><strong>{item.name}</strong><span>v{item.version} · {human(item.development_status)}</span></button>)}</div>
            {selected && <><p className="tri-package-summary">{selected.summary}</p>
              <div className="tri-data-source"><span>Data</span><div><strong>{data.instrument.dataset.description}</strong><small>{data.instrument.dataset.features.join(' · ')}</small></div><span>{human(data.instrument.dataset.status)}</span></div>
              <div className="tri-pipeline">{selected.components.map(component => <details key={component.id}><summary><span className="tri-component-code">{component.id}</span><span><strong>{component.name}</strong><small>{component.purpose || human(component.kind || 'Component')}</small></span><span className="tri-component-state">{human(output?.components.find(item => item.id === component.id)?.runtime_status || 'UNAVAILABLE')}</span><b aria-hidden="true">+</b></summary><div className="tri-component-detail"><p>{component.kind && human(component.kind)}{component.depends_on?.length ? ` · Inputs from ${component.depends_on.join(', ')}` : ' · Uses dataset features'}</p><dl>{Object.entries(output?.components.find(item => item.id === component.id)?.values || {}).map(([field, value]) => <div key={field}><dt>{human(field)}</dt><dd>{value == null ? 'Awaiting inference' : String(value)}</dd></div>)}</dl></div></details>)}</div>
              <div className="tri-decision"><header><span>Decision</span><strong>{decision?.decision || 'Awaiting inference'}</strong></header><p>{decision?.reason}</p><div aria-label="Possible strategy outcomes">{['LONG', 'SHORT', 'NO TRADE'].map(value => <span key={value}>{value}</span>)}</div></div>
              {selected.reported_results && selected.reported_results.length > 0 && <details className="tri-notebook-results"><summary>Reported notebook evaluations · {selected.reported_results.length}</summary>{selected.reported_results.map(result => <div key={result.id}><strong>{result.status} · {result.source_ref}</strong><p>{result.summary}</p></div>)}</details>}
            </>}
          </section>
          <section className="tri-instrument-section tri-trading-card-section"><header><div><span className="tri-eyebrow">02 · Positions</span><h2>Trading card</h2></div></header>
            <p className="tri-source-label">Paper records · Entries, additions and exits use the shared portfolio ledger.</p>
            <PositionCardWorkspace key={`${session?.userName}:${instrumentId}`} positions={data.positions} sourceSessionId={`trishul:${instrumentId}`} asset={data.instrument.name}
              username={session?.userName || ''} readOnly={readOnly}
              strategy={selected ? { strategy_id: selected.id, version: selected.version, name: selected.name } : undefined}
              saveCard={card => service.saveCard(instrumentId, card)} onSaved={() => setRefresh(value => value + 1)} />
          </section>

        </main>
        <div className="tri-splitter" role="separator" aria-label="Resize instrument and Maya panels" aria-orientation="vertical" aria-valuemin={30} aria-valuemax={72} aria-valuenow={Math.round(leftWidth)} tabIndex={0}
          onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); resize(event.clientX); }}
          onPointerMove={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) resize(event.clientX); }}
          onPointerUp={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }}
          onKeyDown={event => { if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); setLeftWidth(value => Math.min(72, Math.max(30, value + (event.key === 'ArrowLeft' ? -2 : 2)))); } }} />
        <TrishulMaya key={`${session?.userName}:${instrumentId}`} workspace={data} packageId={selected?.id} />
      </div>
    </>}
    {register && <PublicationDialog kind="strategy" items={[]} service={service} defaultInstrument={data?.instrument.symbol} defaultTimeframe={data?.instrument.timeframe} close={() => setRegister(false)} saved={item => { setRegister(false); setParams({ instrument: instrumentId, package: item.id }, { replace: true }); setRefresh(value => value + 1); }} />}
  </div>;
}
