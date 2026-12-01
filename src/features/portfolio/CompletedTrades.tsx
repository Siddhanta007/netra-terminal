import { useEffect, useState } from 'react';
import ClosedTradeRecords from '@/features/trades/ClosedTradeRecords';
import { useNetraUtils } from '@/hooks/useNetraUtils';
import { API_BASE } from '@/utils/constants';
import { ActionSpinner } from '@/components/UI/LoadingSpinners';

type ClosedTrade = {
  id: string;
  instrument: { symbol: string; currency: string };
  quantity: string;
  average_entry_price: string;
  exit_price: string;
  net_pnl: string;
  closed_at: string;
  product_id: string;
  source_position_id: string;
};
type Statistics = { completed_trade_count: number; realised_net_pnl: string; currency: string };

export default function CompletedTrades({ portfolioId, readOnly = false }: { portfolioId: string; readOnly?: boolean }) {
  const { getAuthHeaders } = useNetraUtils();
  const [rows, setRows] = useState<ClosedTrade[]>([]);
  const [stats, setStats] = useState<Statistics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    const headers = getAuthHeaders();
    void Promise.all([
      fetch(`${API_BASE}/api/ledger/completed-trades?portfolio_id=${encodeURIComponent(portfolioId)}&limit=100`, { headers, signal: controller.signal }),
      fetch(`${API_BASE}/api/ledger/portfolios/${encodeURIComponent(portfolioId)}/statistics`, { headers, signal: controller.signal }),
    ]).then(async responses => {
      for (const response of responses) {
        if (!response.ok) throw new Error('Completed trades could not load');
      }
      const [trades, totals] = await Promise.all(responses.map(response => response.json()));
      if (!controller.signal.aborted) { setRows(trades); setStats(totals); }
    }).catch(reason => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Completed trades could not load');
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [portfolioId, getAuthHeaders, refresh]);

  const money = (value: string, currency: string) => new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 2 }).format(Number(value));
  return <section className="portfolio-completed-trades" aria-label="Completed trade ledger">
    <header>
      <div><span className="portfolio-definition-kicker">Completed trades</span><strong>{stats ? `${stats.completed_trade_count} recorded · ${money(stats.realised_net_pnl, stats.currency)} realised` : 'Portfolio ledger'}</strong></div>
      <button type="button" disabled={loading} onClick={() => setRefresh(value => value + 1)} aria-label="Refresh completed trades">↻</button>
    </header>
    {loading ? <div className="portfolio-ledger-message"><ActionSpinner compact label="Loading trades" /></div>
      : error ? <p className="portfolio-ledger-message" role="alert">{error}</p>
      : !rows.length ? <p className="portfolio-ledger-message">Closed quantities will appear here when an exit is saved.</p>
      : <div className="portfolio-closed-table-wrap"><table>
        <thead><tr><th>Instrument</th><th>Quantity</th><th>Entry</th><th>Exit</th><th>Net P&amp;L</th><th>Closed</th></tr></thead>
        <tbody>{rows.map(trade => <tr key={trade.id} title={`${trade.product_id} · ${trade.source_position_id}`}>
          <td><strong>{trade.instrument.symbol}</strong><small>{trade.product_id}</small></td>
          <td>{trade.quantity}</td><td>{trade.average_entry_price}</td><td>{trade.exit_price}</td>
          <td className={Number(trade.net_pnl) < 0 ? 'is-negative' : 'is-positive'}>{money(trade.net_pnl, trade.instrument.currency)}</td>
          <td>{new Date(trade.closed_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</td>
        </tr>)}</tbody>
      </table>{stats && stats.completed_trade_count > rows.length && <p className="portfolio-ledger-message">Showing the latest {rows.length} trades. Totals include all completed trades.</p>}</div>}
  <ClosedTradeRecords portfolioId={portfolioId} refreshKey={refresh} readOnly={readOnly} /></section>;
}
