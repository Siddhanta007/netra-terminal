import { useEffect, useState, type ReactNode } from 'react';
import { API_BASE } from '@/utils/constants';
import { useNetraUtils } from '@/hooks/useNetraUtils';
import { ActionSpinner } from '@/components/UI/LoadingSpinners';
import type { Definition, ResearchDetail as Detail } from '../types';

export const readable = (key: string) => key.replace(/_/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase());
export const timestamp = (value: string) => new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

function Value({ value }: { value: unknown }): ReactNode {
  if (value == null || value === '') return <span className="tri-muted">Not provided</span>;
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) return <ul>{value.map((item, index) => <li key={index}><Value value={item} /></li>)}</ul>;
  if (typeof value === 'object') return <dl className="tri-nested-values">{Object.entries(value).map(([key, entry]) => <div key={key}><dt>{readable(key)}</dt><dd><Value value={entry} /></dd></div>)}</dl>;
  return String(value);
}

function Fields({ data }: { data: Definition }) {
  return <dl className="tri-definition-fields">{Object.entries(data).map(([key, value]) => <div key={key}><dt>{readable(key)}</dt><dd><Value value={value} /></dd></div>)}</dl>;
}

export function Empty({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return <div className="tri-empty"><span className="tri-empty-mark" aria-hidden="true">↗</span><h2>{title}</h2><p>{children}</p>{action}</div>;
}

function StrategyPositions({ detail }: { detail: Detail }) {
  const { getAuthHeaders } = useNetraUtils();
  const [positions, setPositions] = useState<Array<{ id: string; instrument: { symbol: string }; direction: string; state: { status: string; open_quantity: string; realised_net_pnl: string }; strategy?: { version: string | number } }>>([]);
  const [trades, setTrades] = useState<Array<{ id: string; instrument: { symbol: string; currency: string }; quantity: string; net_pnl: string; closed_at: string; strategy?: { version: string | number } }>>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    const query = `strategy_id=${encodeURIComponent(detail.id)}`;
    void Promise.all([fetch(`${API_BASE}/api/ledger/positions?${query}`, { headers: getAuthHeaders(), signal: controller.signal }), fetch(`${API_BASE}/api/ledger/completed-trades?${query}`, { headers: getAuthHeaders(), signal: controller.signal })])
      .then(async responses => {
        if (responses.some(response => !response.ok)) throw new Error('Position records could not load');
        const [open, closed] = await Promise.all(responses.map(response => response.json()));
        if (!controller.signal.aborted) { setPositions(open); setTrades(closed); }
      }).catch(cause => { if (!controller.signal.aborted) setError(cause.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [detail.id, getAuthHeaders]);
  if (loading) return <div className="tri-loading"><ActionSpinner compact label="Loading positions" /></div>;
  if (error) return <p role="alert" className="tri-error">{error}</p>;
  const selectedPositions = positions.filter(position => String(position.strategy?.version) === detail.selected_version);
  const selectedTrades = trades.filter(trade => String(trade.strategy?.version) === detail.selected_version);
  if (!selectedPositions.length && !selectedTrades.length) return <Empty title="No positions for this version">Positions linked to this strategy version will appear here.</Empty>;
  return <>
    <section className="tri-detail-section"><h3>Positions</h3><div className="tri-table-wrap"><table><thead><tr><th>Instrument</th><th>Direction</th><th>Open quantity</th><th>Status</th></tr></thead><tbody>{selectedPositions.map(position => <tr key={position.id}><td>{position.instrument.symbol}</td><td>{position.direction}</td><td>{position.state.open_quantity}</td><td>{readable(position.state.status.toLowerCase())}</td></tr>)}</tbody></table></div></section>
    <section className="tri-detail-section"><h3>Completed trades</h3><div className="tri-table-wrap"><table><thead><tr><th>Instrument</th><th>Closed quantity</th><th>Net P&amp;L</th><th>Closed</th></tr></thead><tbody>{selectedTrades.map(trade => <tr key={trade.id}><td>{trade.instrument.symbol}</td><td>{trade.quantity}</td><td>{trade.net_pnl} {trade.instrument.currency}</td><td>{timestamp(trade.closed_at)}</td></tr>)}</tbody></table></div></section>
  </>;
}

export default function ResearchDetail({ detail, tab, selectDependency }: { detail: Detail; tab: string; selectDependency: (id: string) => void }) {
  const publication = detail.publication;
  if (tab === 'positions') return <StrategyPositions detail={detail} />;
  if (tab === 'results') return detail.results.length ? <div className="tri-result-list">{detail.results.map(result => <article className="tri-reported-result" key={result.id}>
    <header><span className={`tri-status ${result.status === 'FAILED' ? 'is-failed' : ''}`}>{result.status === 'FAILED' ? 'Failed' : 'Reported result'}</span><time>{timestamp(result.updated_at)}</time></header>
    <p>{result.summary}</p>
    {Object.keys(result.metrics).length > 0 && <div className="tri-metric-grid">{Object.entries(result.metrics).map(([key, value]) => <div key={key}><span>{readable(key)}</span><strong>{new Intl.NumberFormat('en-IN', { maximumFractionDigits: 6 }).format(value)}<small>{result.metric_units[key] || ''}</small></strong></div>)}</div>}
    <details><summary>Evaluation and provenance</summary><Fields data={{ source: result.source_ref, ...result.evaluation, parameters: result.parameters }} /></details>
  </article>)}</div> : <Empty title="No measured results yet">Publish results from your notebook or record an existing result for this version.</Empty>;
  if (tab === 'configuration') return <>
    <section className="tri-detail-section"><h3>Parameters</h3>{Object.keys(publication.parameters).length ? <Fields data={publication.parameters} /> : <p className="tri-muted">No parameters registered.</p>}</section>
    <section className="tri-detail-section"><h3>Source references</h3><Fields data={{ notebook: publication.notebook_ref, implementation: publication.implementation_ref, instruments: publication.instruments, timeframes: publication.timeframes }} /></section>
    <p className="tri-context-note">Changes are published as a new version. Existing results keep their original definition.</p>
  </>;
  return <>
    <section className="tri-detail-section tri-overview-copy"><h3>{detail.kind === 'strategy' ? 'Method' : detail.kind === 'model' ? 'Purpose' : 'Dataset'}</h3><p>{publication.summary || 'Add a description in the next published version.'}</p>
      {(publication.instruments.length > 0 || publication.timeframes.length > 0) && <div className="tri-tags">{[...publication.instruments, ...publication.timeframes].map((tag, index) => <span key={`${tag}-${index}`}>{tag}</span>)}</div>}
    </section>
    {Object.keys(publication.definition).length > 0 && <section className="tri-detail-section"><h3>{detail.kind === 'strategy' ? 'Rules and requirements' : detail.kind === 'model' ? 'Model definition' : 'Coverage and quality'}</h3><Fields data={publication.definition} /></section>}
    {detail.dependency_details.length > 0 && <section className="tri-detail-section"><h3>Linked models and datasets</h3><div className="tri-dependencies">{detail.dependency_details.map(ref => <button type="button" key={`${ref.artifact_id}:${ref.version}`} onClick={() => selectDependency(ref.artifact_id)}><span>{ref.name}</span><small>v{ref.version}{ref.archived ? ' · Archived' : ''}</small><span aria-hidden="true">↗</span></button>)}</div></section>}
    <section className="tri-detail-section"><h3>Publication</h3><Fields data={{ notebook: publication.notebook_ref, implementation: publication.implementation_ref, registered: timestamp(publication.updated_at) }} /></section>
  </>;
}
