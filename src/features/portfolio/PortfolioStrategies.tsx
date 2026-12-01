import { useEffect, useState } from 'react';
import { ActionSpinner } from '@/components/UI/LoadingSpinners';
import { useNetraUtils } from '@/hooks/useNetraUtils';
import { API_BASE } from '@/utils/constants';

type ParameterValue = string | number | boolean | null;
type Parameter = {
  key: string; label: string; type: 'number' | 'integer' | 'boolean' | 'string' | 'choice';
  default: ParameterValue; required: boolean; minimum?: number; maximum?: number;
  step?: number; choices: string[];
};
type Strategy = { id: string; name: string; version: string; description: string; parameters: Parameter[]; runnable: boolean };

export default function PortfolioStrategies({ portfolioId, hasHoldings }: { portfolioId: string; hasHoldings: boolean }) {
  const { getAuthHeaders } = useNetraUtils();
  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [values, setValues] = useState<Record<string, ParameterValue>>({});
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const selected = strategies.find(strategy => strategy.id === selectedId);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    fetch(`${API_BASE}/api/portfolio-notebook-strategies`, { headers: getAuthHeaders(), signal: controller.signal })
      .then(async response => { if (!response.ok) throw new Error('Published strategies could not load.'); return response.json(); })
      .then(rows => { if (!controller.signal.aborted) setStrategies(rows); })
      .catch(cause => { if (!controller.signal.aborted) setError(cause.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [getAuthHeaders, refresh]);

  const run = async () => {
    if (!selected || running) return;
    setRunning(true); setError('');
    try {
      const response = await fetch(`${API_BASE}/api/portfolios/${encodeURIComponent(portfolioId)}/strategy-runs`, {
        method: 'POST', headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ strategy_id: selected.id, parameters: values }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(typeof payload.detail === 'string' ? payload.detail : 'Strategy run failed.');
      window.dispatchEvent(new CustomEvent('netra:portfolio-analysis-completed', { detail: { portfolioId, events: payload.events } }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Strategy run failed.');
    } finally { setRunning(false); }
  };

  return <section className="portfolio-strategies-section" aria-label="Portfolio strategies">
    <header><div className="portfolio-strategies-tab"><span>Strategies</span><small>{strategies.length}</small></div><button type="button" className="portfolio-strategies-refresh" disabled={loading || running} onClick={() => setRefresh(value => value + 1)} aria-label="Refresh published strategies" title="Refresh published strategies">↻</button></header>
    {loading ? <div className="portfolio-strategies-state"><ActionSpinner label="Loading strategies" compact /></div>
      : !strategies.length ? <div className="portfolio-strategies-state"><strong>No published strategies yet</strong><p>Strategies published from your notebooks will appear here.</p></div>
      : <form onSubmit={event => { event.preventDefault(); void run(); }}>
        <div className="portfolio-strategy-selection-row">
          <label><span>Published strategy</span><select aria-label="Published portfolio strategy" required disabled={running} value={selectedId} onChange={event => {
            const strategy = strategies.find(item => item.id === event.target.value);
            setSelectedId(event.target.value); setError('');
            setValues(Object.fromEntries((strategy?.parameters || []).map(parameter => [parameter.key, parameter.default ?? (parameter.type === 'boolean' ? false : '')])));
          }}><option value="">Select a strategy</option>{strategies.map(strategy => <option key={strategy.id} value={strategy.id}>{strategy.name} · v{strategy.version}</option>)}</select></label>
          <button type="submit" className="portfolio-strategy-run" disabled={running || !selected || !selected.runnable || !hasHoldings}>{running ? <ActionSpinner label="Running" compact /> : 'Run strategy'}</button>
        </div>
        {selected && <>
          {selected.description && <p className="portfolio-strategy-description">{selected.description}</p>}
          {selected.parameters.length > 0 && <div className="portfolio-strategy-parameters">{selected.parameters.map(parameter => <label key={parameter.key}><span>{parameter.label}{!parameter.required && <small> · optional</small>}</span>
            {parameter.type === 'choice' ? <select disabled={running} required={parameter.required} value={String(values[parameter.key] ?? '')} onChange={event => setValues(current => ({ ...current, [parameter.key]: event.target.value }))}><option value="">Select</option>{parameter.choices.map(choice => <option key={choice} value={choice}>{choice}</option>)}</select>
              : parameter.type === 'boolean' ? <select disabled={running} value={String(values[parameter.key] ?? false)} onChange={event => setValues(current => ({ ...current, [parameter.key]: event.target.value === 'true' }))}><option value="true">Yes</option><option value="false">No</option></select>
              : <input disabled={running} type={parameter.type === 'string' ? 'text' : 'number'} required={parameter.required} min={parameter.minimum ?? undefined} max={parameter.maximum ?? undefined} step={parameter.step ?? (parameter.type === 'integer' ? 1 : 'any')} value={String(values[parameter.key] ?? '')} onChange={event => setValues(current => ({ ...current, [parameter.key]: event.target.value === '' ? null : parameter.type === 'string' ? event.target.value : Number(event.target.value) }))} />}
          </label>)}</div>}
          <small className="portfolio-strategy-run-note">{!selected.runnable ? 'Notebook runner not connected yet.' : !hasHoldings ? 'Save a holding to run this strategy.' : 'Uses saved holdings. Results appear in the Maya canvas.'}</small>
        </>}
      </form>}
    {error && <p className="portfolio-strategy-error" role="alert">{error}</p>}
  </section>;
}
