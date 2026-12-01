import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useNetraUtils } from '@/hooks/useNetraUtils';
import { ActionSpinner } from '@/components/UI/LoadingSpinners';
import { createTrishulService } from './service';
import type { InstrumentSummary } from './types';
import './trishul.css';

const label = (value: string) => value.toLowerCase().replace(/_/g, ' ');

export default function TrishulInstruments() {
  const { getAuthHeaders } = useNetraUtils();
  const service = useMemo(() => createTrishulService(getAuthHeaders), [getAuthHeaders]);
  const navigate = useNavigate();
  const [items, setItems] = useState<InstrumentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    service.instruments(controller.signal).then(data => setItems(data.instruments)).catch(cause => {
      if (!controller.signal.aborted) setError(cause.message);
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [service, retry]);
  return <section className="tri-instrument-home">
    <div className="tri-home-stats">{[
      ['Instruments', loading ? '—' : items.length],
      ['Strategy packages', loading ? '—' : items.reduce((total, item) => total + item.strategy_count, 0)],
      ['Connected runtimes', loading ? '—' : items.filter(item => item.runtime_status === 'RUNNING').length],
    ].map(([name, value]) => <div key={name}><span>{name}</span><strong>{value}</strong></div>)}</div>
    <header><h2>Instrument workspaces</h2><p>Inspect assessments, strategy packages and positions for each instrument.</p></header>
    {loading ? <div className="tri-home-loading"><ActionSpinner label="Loading instruments" /></div> : error ? <p role="alert">{error} <button onClick={() => setRetry(value => value + 1)}>Retry</button></p> : <div className="tri-table-wrap"><table><thead><tr><th>Instrument</th><th>Timeframe</th><th>Strategies</th><th>Development</th><th>Runtime</th><th /></tr></thead><tbody>{items.map(item => <tr key={item.id}><td><strong>{item.name}</strong><small>{item.symbol}</small></td><td>{item.timeframe}</td><td>{item.strategy_count}</td><td>{label(item.development_status)}</td><td>{label(item.runtime_status)}</td><td><button onClick={() => navigate(`/products/trishul/terminal?instrument=${encodeURIComponent(item.id)}`)}>Open workspace ↗</button></td></tr>)}</tbody></table>{!items.length && <p>No instruments registered.</p>}</div>}
  </section>;
}
