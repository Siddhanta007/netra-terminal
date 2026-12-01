import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Footer from '../components/Layout/Footer';
import ProductPageHero from '../components/Layout/ProductPageHero';
import PortfolioMaya from '../features/portfolio/PortfolioMaya';
import PortfolioStrategies from '../features/portfolio/PortfolioStrategies';
import CompletedTrades from '../features/portfolio/CompletedTrades';
import { ActionSpinner } from '../components/UI/LoadingSpinners';
import { PageGraphics } from '../components/UI/PageGraphics';
import { useNetraUtils } from '../hooks/useNetraUtils';
import { useNetra } from '../context/NetraContext';
import { API_BASE } from '../utils/constants';
import './PortfolioPage.css';

const PORTFOLIO_ACCENT = '#aa9764';

type Holding = {
  id: string;
  symbol: string;
  name: string;
  asset_class: string;
  sector: string;
  side: 'LONG' | 'SHORT';
  quantity: number;
  average_price: number;
  current_price: number;
  previous_close: number;
  exchange: string;
  quote_currency: string;
  quote_as_of: string;
  stop_price: number;
  target_weight: number;
};

type Portfolio = {
  id: string;
  name: string;
  base_currency: string;
  benchmark: string;
  capital?: number;
  cash: number;
  as_of_date?: string;
  holdings: Holding[];
  updated_at: string;
  access_role?: 'OWNER' | 'EDITOR' | 'VIEWER';
  execution_mode?: 'ACTUAL' | 'PAPER' | 'BACKTEST';
};

type MarketSearchResult = {
  symbol: string;
  name: string;
  exchange: string;
  sector: string;
  quote_currency: string;
  instrument_type?: string;
};

const emptyHolding = (): Holding => ({
  id: `H-${Date.now()}-${Math.random().toString(16).slice(2, 7)}`,
  symbol: '',
  name: '',
  asset_class: 'Equity',
  sector: '',
  side: 'LONG',
  quantity: 0,
  average_price: 0,
  current_price: 0,
  previous_close: 0,
  exchange: '',
  quote_currency: 'INR',
  quote_as_of: '',
  stop_price: 0,
  target_weight: 0,
});

function currency(value: number, code = 'INR') {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: code || 'INR', maximumFractionDigits: 0 }).format(Number(value || 0));
}

const today = () => new Date().toISOString().slice(0, 10);

async function readError(response: Response) {
  try {
    const body = await response.json();
    return body.detail || body.message || 'Request failed';
  } catch {
    return 'Request failed';
  }
}

export default function PortfolioPage() {
  const { getAuthHeaders, showToast } = useNetraUtils();
  const { setConfirmModal, session } = useNetra();
  const location = useLocation();
  const navigate = useNavigate();
  const terminalMatch = location.pathname.match(/^\/products\/rudra\/terminal\/([^/]+)$/);
  const routePortfolioId = terminalMatch ? decodeURIComponent(terminalMatch[1]) : '';
  const isTerminal = Boolean(terminalMatch);
  const [portfolios, setPortfolios] = useState<Portfolio[]>([]);
  const [strategies, setStrategies] = useState<Array<{ id: string }>>([]);
  const [selectedId, setSelectedId] = useState('');
  const [draft, setDraft] = useState<Portfolio | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showCreatePortfolio, setShowCreatePortfolio] = useState(false);
  const [portfolioForm, setPortfolioForm] = useState({
    name: '',
    base_currency: 'INR',
    benchmark: '',
    capital: 0,
    cash: 0,
    as_of_date: today(),
  });
  const [terminalHoldings, setTerminalHoldings] = useState<Holding[]>([]);
  const [selectedHoldingId, setSelectedHoldingId] = useState('');
  const [holdingDraft, setHoldingDraft] = useState<Holding | null>(null);
  const [quoteLoadingId, setQuoteLoadingId] = useState('');
  const [stockSearchQuery, setStockSearchQuery] = useState('');
  const [stockSearchResults, setStockSearchResults] = useState<MarketSearchResult[]>([]);
  const [stockSearchLoading, setStockSearchLoading] = useState(false);
  const [stockSearchOpen, setStockSearchOpen] = useState(false);
  const stockSearchRef = useRef<HTMLLabelElement>(null);
  const savedPortfoliosRef = useRef<HTMLElement>(null);
  const [leftPanePercent, setLeftPanePercent] = useState(50);
  const [isSplitResizing, setIsSplitResizing] = useState(false);
  const portfolioSplitRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const dismiss = (event: PointerEvent) => {
      if (!stockSearchRef.current?.contains(event.target as Node)) setStockSearchOpen(false);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, []);
  const portfolioStats = useMemo(() => {
    let holdingsValue = 0;
    let cash = 0;
    let holdingCount = 0;
    portfolios.forEach(portfolio => {
      cash += Number(portfolio.cash || 0);
      holdingCount += portfolio.holdings?.length || 0;
      holdingsValue += (portfolio.holdings || []).reduce(
        (sum, holding) => sum + Number(holding.quantity || 0) * Number(holding.current_price || 0),
        0,
      );
    });
    return { holdingsValue, cash, holdingCount, totalValue: holdingsValue + cash };
  }, [portfolios]);

  const terminalStats = useMemo(() => {
    const invested = terminalHoldings.reduce(
      (sum, holding) => sum + Number(holding.quantity || 0) * Number(holding.average_price || 0),
      0,
    );
    const marketValue = terminalHoldings.reduce(
      (sum, holding) => sum + Number(holding.quantity || 0) * Number(holding.current_price || holding.average_price || 0),
      0,
    );
    const todayPnl = terminalHoldings.reduce((sum, holding) => {
      const multiplier = holding.side === 'SHORT' ? -1 : 1;
      const current = Number(holding.current_price || holding.average_price || 0);
      const previous = Number(holding.previous_close || current);
      return sum + Number(holding.quantity || 0) * (current - previous) * multiplier;
    }, 0);
    const totalPnl = terminalHoldings.reduce((sum, holding) => {
      const multiplier = holding.side === 'SHORT' ? -1 : 1;
      const current = Number(holding.current_price || holding.average_price || 0);
      return sum + Number(holding.quantity || 0) * (current - Number(holding.average_price || 0)) * multiplier;
    }, 0);
    const capital = Number(portfolioForm.capital || 0);
    const unallocated = capital - invested;
    return {
      invested,
      marketValue,
      unallocated,
      todayPnl,
      totalPnl,
      totalAmount: unallocated + marketValue,
      pnl: totalPnl,
      allocation: capital > 0 ? (invested / capital) * 100 : 0,
    };
  }, [portfolioForm.capital, terminalHoldings]);

  const savedHolding = useMemo(
    () => terminalHoldings.find(holding => holding.id === selectedHoldingId) || null,
    [selectedHoldingId, terminalHoldings],
  );
  const selectedHolding = holdingDraft;

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const headers = getAuthHeaders();
      const [portfolioResponse, strategyResponse] = await Promise.all([
        fetch(`${API_BASE}/api/portfolios`, { headers }),
        fetch(`${API_BASE}/api/portfolio-notebook-strategies`, { headers }).catch(() => null),
      ]);
      if (!portfolioResponse.ok) throw new Error(await readError(portfolioResponse));
      const [portfolioRows, strategyRows] = await Promise.all([portfolioResponse.json(), strategyResponse?.ok ? strategyResponse.json() : Promise.resolve([])]);
      setPortfolios(portfolioRows);
      setStrategies(strategyRows);
      const nextId = routePortfolioId || selectedId || portfolioRows[0]?.id || '';
      setSelectedId(nextId);
      const next = portfolioRows.find((item: Portfolio) => item.id === nextId) || null;
      setDraft(next ? structuredClone(next) : null);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Portfolio workspace could not load', 'error');
    } finally {
      setLoading(false);
    }
  }, [getAuthHeaders, routePortfolioId, selectedId, showToast]);

  useEffect(() => { void loadWorkspace(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isTerminal) return;
    if (draft) {
      setPortfolioForm({
        name: draft.name,
        base_currency: draft.base_currency || 'INR',
        benchmark: draft.benchmark || '',
        capital: Number(draft.capital || (Number(draft.cash || 0) + (draft.holdings || []).reduce((sum, holding) => sum + Number(holding.quantity || 0) * Number(holding.average_price || 0), 0))),
        cash: Number(draft.cash || 0),
        as_of_date: draft.as_of_date || today(),
      });
      setTerminalHoldings(structuredClone(draft.holdings || []));
      setSelectedHoldingId('');
      setHoldingDraft(null);
      return;
    }
    if (routePortfolioId === 'new') {
      setPortfolioForm({ name: '', base_currency: 'INR', benchmark: '', capital: 0, cash: 0, as_of_date: today() });
      setTerminalHoldings([]);
      setSelectedHoldingId('');
      setHoldingDraft(null);
    }
  }, [draft, isTerminal, routePortfolioId]);

  useEffect(() => {
    if (!isTerminal || !draft?.id) return;
    let cancelled = false;
    const loadSnapshot = async () => {
      try {
        const response = await fetch(`${API_BASE}/api/portfolios/${encodeURIComponent(draft.id)}/snapshot`, { headers: getAuthHeaders() });
        if (!response.ok) return;
        const snapshot = await response.json();
        if (!cancelled && Array.isArray(snapshot.holdings)) setTerminalHoldings(current => current.map(holding => {
          const quote = (snapshot.holdings as Holding[]).find(item => item.id === holding.id && item.symbol === holding.symbol);
          return quote ? { ...holding, name: quote.name || holding.name, exchange: quote.exchange || holding.exchange, current_price: quote.current_price, previous_close: quote.previous_close, quote_as_of: quote.quote_as_of, quote_currency: quote.quote_currency || holding.quote_currency } : holding;
        }));
      } catch {
        // Stored holding data remains usable while the quote provider is unavailable.
      }
    };
    void loadSnapshot();
    return () => { cancelled = true; };
  }, [draft?.id, getAuthHeaders, isTerminal]);

  useEffect(() => {
    if (!selectedHoldingId || stockSearchQuery.trim().length < 2) {
      setStockSearchResults([]);
      setStockSearchLoading(false);
      return;
    }
    if (selectedHolding?.symbol && stockSearchQuery.trim() === selectedHolding.name) {
      setStockSearchResults([]);
      setStockSearchLoading(false);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setStockSearchLoading(true);
      try {
        const response = await fetch(`${API_BASE}/api/portfolio-market/search?q=${encodeURIComponent(stockSearchQuery.trim())}`, { headers: getAuthHeaders(), signal: controller.signal });
        if (!response.ok) return;
        const payload = await response.json();
        setStockSearchResults(Array.isArray(payload.results) ? payload.results : []);
      } catch (error) {
        if (!(error instanceof DOMException && error.name === 'AbortError')) setStockSearchResults([]);
      } finally {
        if (!controller.signal.aborted) setStockSearchLoading(false);
      }
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [getAuthHeaders, selectedHolding?.name, selectedHolding?.symbol, selectedHoldingId, stockSearchQuery]);

  const selectPortfolio = (portfolio: Portfolio) => {
    setSelectedId(portfolio.id);
    setDraft(structuredClone(portfolio));
  };

  const createPortfolio = async () => {
    if (!portfolioForm.name.trim()) { showToast('Give the portfolio a name', 'error'); return; }
    setSaving(true);
    try {
      const response = await fetch(`${API_BASE}/api/portfolios`, {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ ...portfolioForm, cash: terminalStats.unallocated, holdings: terminalHoldings }),
      });
      if (!response.ok) throw new Error(await readError(response));
      const created: Portfolio = await response.json();
      setPortfolios(current => [created, ...current]);
      selectPortfolio(created);
      setPortfolioForm({ name: '', base_currency: 'INR', benchmark: '', capital: 0, cash: 0, as_of_date: today() });
      setTerminalHoldings([]);
      setShowCreatePortfolio(false);
      showToast('Portfolio created');
      navigate(`/products/rudra/terminal/${encodeURIComponent(created.id)}`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Portfolio could not be created', 'error');
    } finally { setSaving(false); }
  };

  const savePortfolioDefinition = async () => {
    if (!portfolioForm.name.trim()) { showToast('Give the portfolio a name', 'error'); return; }
    if (!portfolioForm.as_of_date) { showToast('Choose the portfolio date', 'error'); return; }
    if (portfolioForm.capital <= 0) { showToast('Enter a portfolio amount greater than zero', 'error'); return; }
    if (!terminalHoldings.length && (!draft || routePortfolioId === 'new')) { showToast('Add at least one stock to the portfolio', 'error'); return; }
    if (terminalHoldings.some(holding => !holding.symbol.trim() || holding.quantity <= 0 || holding.average_price <= 0)) {
      showToast('Every stock needs a symbol, volume and average price', 'error');
      return;
    }
    if (!draft || routePortfolioId === 'new') {
      await createPortfolio();
      return;
    }
    setSaving(true);
    try {
      const response = await fetch(`${API_BASE}/api/portfolios/${encodeURIComponent(draft.id)}`, {
        method: 'PATCH',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          name: portfolioForm.name,
          base_currency: portfolioForm.base_currency,
          benchmark: portfolioForm.benchmark,
          capital: Number(portfolioForm.capital),
          cash: terminalStats.unallocated,
          as_of_date: portfolioForm.as_of_date,
          holdings: terminalHoldings,
        }),
      });
      if (!response.ok) throw new Error(await readError(response));
      const saved: Portfolio = await response.json();
      setDraft(saved);
      setPortfolios(current => current.map(item => item.id === saved.id ? saved : item));
      showToast('Portfolio definition saved');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Portfolio could not be saved', 'error');
    } finally {
      setSaving(false);
    }
  };

  const updateTerminalHolding = <K extends keyof Holding>(id: string, field: K, value: Holding[K]) => {
    setHoldingDraft(current => current?.id === id ? { ...current, [field]: value } : current);
  };

  const saveStock = async () => {
    if (!holdingDraft || saving) return;
    if (!draft?.id) { showToast('Open a saved portfolio before adding stocks', 'error'); return; }
    if (!holdingDraft.symbol.trim()) { showToast(stockSearchQuery.trim() ? 'Choose a matching company from the dropdown. Company search requires the TradingView connection.' : 'Search for and select a company', 'error'); return; }
    if (!Number.isFinite(holdingDraft.quantity) || holdingDraft.quantity <= 0 || !Number.isFinite(holdingDraft.average_price) || holdingDraft.average_price <= 0) {
      showToast('Enter a valid quantity and buying price', 'error');
      return;
    }
    const nextHoldings = terminalHoldings.some(item => item.id === holdingDraft.id)
      ? terminalHoldings.map(item => item.id === holdingDraft.id ? { ...holdingDraft } : item)
      : [...terminalHoldings, { ...holdingDraft }];
    const invested = nextHoldings.reduce((sum, item) => sum + item.quantity * item.average_price, 0);
    setSaving(true);
    try {
      const response = await fetch(`${API_BASE}/api/portfolios/${encodeURIComponent(draft.id)}`, {
        method: 'PATCH',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ holdings: nextHoldings, cash: Number(portfolioForm.capital || 0) - invested }),
      });
      if (!response.ok) throw new Error(await readError(response));
      const saved: Portfolio = await response.json();
      setDraft(saved);
      setTerminalHoldings(saved.holdings || []);
      setPortfolios(current => current.map(item => item.id === saved.id ? saved : item));
      setHoldingDraft(null);
      setStockSearchQuery('');
      setStockSearchResults([]);
      showToast('Stock saved');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Stock could not be saved', 'error');
    } finally {
      setSaving(false);
    }
  };

  const hydrateHoldingQuote = async (id: string, requestedSymbol?: string) => {
    const holding = holdingDraft?.id === id ? holdingDraft : null;
    const symbol = (requestedSymbol || holding?.symbol || '').trim().toUpperCase();
    if (!symbol) return;
    setQuoteLoadingId(id);
    try {
      const response = await fetch(`${API_BASE}/api/portfolio-market/quote/${encodeURIComponent(symbol)}`, { headers: getAuthHeaders() });
      if (!response.ok) throw new Error(await readError(response));
      const quote = await response.json();
      setHoldingDraft(current => current?.id === id && current.symbol === symbol ? {
        ...current,
        symbol,
        name: quote.name || current.name,
        exchange: quote.exchange || current.exchange,
        quote_currency: quote.quote_currency || current.quote_currency || 'INR',
        current_price: Number(quote.current_price || current.current_price || 0),
        previous_close: Number(quote.previous_close || current.previous_close || 0),
        quote_as_of: quote.quote_as_of || current.quote_as_of,
      } : current);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Market quote could not load', 'error');
    } finally {
      setQuoteLoadingId('');
    }
  };

  const addTerminalHolding = () => {
    const holding = emptyHolding();
    setHoldingDraft(holding);
    setSelectedHoldingId(holding.id);
    setStockSearchQuery('');
    setStockSearchResults([]);
  };

  const openHoldingEditor = (holding: Holding) => {
    setHoldingDraft({ ...holding });
    setSelectedHoldingId(holding.id);
    setStockSearchQuery(holding.name || holding.symbol);
    setStockSearchResults([]);
  };

  const chooseStockMatch = (match: MarketSearchResult) => {
    if (!selectedHoldingId) return;
    setHoldingDraft(current => current?.id === selectedHoldingId ? {
      ...current,
      symbol: match.symbol,
      name: match.name,
      exchange: match.exchange,
      sector: match.sector,
      quote_currency: match.quote_currency || 'INR',
      current_price: 0,
      previous_close: 0,
      quote_as_of: '',
    } : current);
    setStockSearchQuery(match.name);
    setStockSearchResults([]);
    void hydrateHoldingQuote(selectedHoldingId, match.symbol);
  };

  const deleteTerminalHolding = (id: string) => {
    setTerminalHoldings(current => current.filter(item => item.id !== id));
    if (selectedHoldingId === id) setSelectedHoldingId('');
    if (holdingDraft?.id === id) setHoldingDraft(null);
  };

  const closeHoldingEditor = () => {
    setHoldingDraft(null);
    setSelectedHoldingId('');
    setStockSearchQuery('');
    setStockSearchResults([]);
  };

  const resizePortfolioSplit = (clientX: number) => {
    const bounds = portfolioSplitRef.current?.getBoundingClientRect();
    if (!bounds?.width) return;
    const next = Math.max(30, Math.min(70, ((clientX - bounds.left) / bounds.width) * 100));
    setLeftPanePercent(Number(next.toFixed(2)));
  };

  const startPortfolioSplitResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsSplitResizing(true);
    resizePortfolioSplit(event.clientX);
  };

  const openPortfolio = (portfolio: Portfolio) => {
    selectPortfolio(portfolio);
    navigate(`/products/rudra/terminal/${encodeURIComponent(portfolio.id)}`);
  };

  const requestDeletePortfolio = (portfolio: Portfolio) => {
    setConfirmModal({
      title: 'Delete portfolio?',
      desc: `“${portfolio.name}” and its saved holdings will be permanently removed. This cannot be undone.`,
      confirmText: 'Delete portfolio',
      loadingText: 'Deleting portfolio',
      isDanger: true,
      onConfirm: async () => {
        try {
          const response = await fetch(`${API_BASE}/api/portfolios/${encodeURIComponent(portfolio.id)}`, {
            method: 'DELETE',
            headers: getAuthHeaders(),
          });
          if (!response.ok) throw new Error(await readError(response));
          setPortfolios(current => current.filter(item => item.id !== portfolio.id));
          setSelectedId(current => current === portfolio.id ? '' : current);
          setDraft(current => current?.id === portfolio.id ? null : current);
          showToast('Portfolio deleted');
        } catch (error) {
          showToast(error instanceof Error ? error.message : 'Portfolio could not be deleted', 'error');
          throw error;
        }
      },
    });
  };

  if (!isTerminal) {
    return (
      <div className="portfolio-page-root product-landing" style={{ '--portfolio-accent': PORTFOLIO_ACCENT, '--product-accent': '#88733f', '--product-tint': '#f7f4e9' } as CSSProperties}>
        <PageGraphics variant="portfolio" accent={PORTFOLIO_ACCENT} />
        <main className="product-landing-inner rudra-page-main">
          <ProductPageHero name="RUDRA" description="Portfolio management and analysis" image="/portfolio.jpg"
            eyebrow="The portfolio perspective" heading={<>See the positions.<br />Understand the whole.</>}
            body="Build your holdings, follow allocation and performance, and evaluate strategies from your notebooks. Bring portfolio risk, stock research and news into one conversation with Maya."
            onBack={() => navigate('/home')}
            action={<>
              <button type="button" className="product-primary" onClick={() => navigate('/products/rudra/terminal/new')}>New Portfolio<span aria-hidden="true">↗</span></button>
              <button type="button" className="product-primary product-secondary" onClick={() => savedPortfoliosRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' })}>Saved Portfolios<span aria-hidden="true">↓</span></button>
            </>}
            footer={<span className="product-eyebrow">Holdings · Strategies · Research</span>}
          />

          <section className="portfolio-page-stats">
            <div className="portfolio-page-section-heading">
              <div><span className="portfolio-page-kicker">Portfolio estate</span><h2>Aggregate state</h2></div>
              <span>{loading ? <ActionSpinner label="Loading" compact /> : `${portfolios.length} workspaces`}</span>
            </div>
            <div className="portfolio-page-stat-grid">
              <div><span>Saved portfolios</span><strong>{portfolios.length}</strong><small>Independent workspaces</small></div>
              <div><span>Total marked value</span><strong>{currency(portfolioStats.totalValue)}</strong><small>Holdings plus cash</small></div>
              <div><span>Invested capital</span><strong>{currency(portfolioStats.holdingsValue)}</strong><small>Current marked holdings</small></div>
              <div><span>Available cash</span><strong>{currency(portfolioStats.cash)}</strong><small>Across saved portfolios</small></div>
              <div><span>Registered holdings</span><strong>{portfolioStats.holdingCount}</strong><small>Positions under analysis</small></div>
              <div><span>Published strategies</span><strong>{strategies.length}</strong><small>From your notebooks</small></div>
            </div>
          </section>

          <section className="portfolio-page-ledger" ref={savedPortfoliosRef} style={{ scrollMarginTop: '100px' }}>
            <div className="portfolio-page-section-heading">
              <div><span className="portfolio-page-kicker">Saved portfolios</span><h2>Analysis workspaces</h2></div>
              <span>{portfolios.length} available</span>
            </div>
            {loading ? (
              <div className="portfolio-page-ledger-state"><ActionSpinner label="Loading portfolios" /></div>
            ) : (
              <div className="portfolio-page-table-wrap">
                <table className="portfolio-page-table">
                  <thead><tr><th>Portfolio</th><th>Benchmark</th><th>Holdings</th><th>Invested</th><th>Cash</th><th>Total value</th><th>Updated</th><th /></tr></thead>
                  <tbody>
                    {portfolios.map(portfolio => {
                      const invested = (portfolio.holdings || []).reduce((sum, holding) => sum + Number(holding.quantity || 0) * Number(holding.current_price || 0), 0);
                      return (
                        <tr key={portfolio.id} onDoubleClick={() => openPortfolio(portfolio)}>
                          <td><strong>{portfolio.name}</strong><span>{portfolio.id}</span></td>
                          <td>{portfolio.benchmark || '—'}</td>
                          <td>{portfolio.holdings?.length || 0}</td>
                          <td>{currency(invested, portfolio.base_currency)}</td>
                          <td>{currency(portfolio.cash, portfolio.base_currency)}</td>
                          <td><strong>{currency(invested + Number(portfolio.cash || 0), portfolio.base_currency)}</strong></td>
                          <td>{portfolio.updated_at ? new Date(portfolio.updated_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}</td>
                          <td onDoubleClick={event => event.stopPropagation()}>
                            <div className="portfolio-page-row-actions">
                              <button type="button" className="portfolio-page-row-action" onClick={() => openPortfolio(portfolio)}>Open terminal</button>
                              {(!portfolio.access_role || portfolio.access_role === 'OWNER') && <button type="button" className="portfolio-page-row-action is-danger" onClick={() => requestDeletePortfolio(portfolio)} aria-label={`Delete portfolio ${portfolio.name}`}>Delete</button>}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {!portfolios.length && <tr><td colSpan={8} className="portfolio-page-empty">No portfolios yet. Create one to open the analyser terminal.</td></tr>}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </main>
        <Footer accentColor={PORTFOLIO_ACCENT} />
      </div>
    );
  }

  const isNewPortfolio = routePortfolioId === 'new' || !draft;

  return (
    <div className="portfolio-terminal-root" style={{ '--portfolio-accent': PORTFOLIO_ACCENT } as CSSProperties}>
      <header className="portfolio-terminal-header">
        <div className="portfolio-terminal-brand">
          <span>Rudra</span>
          <strong>{isNewPortfolio ? 'New portfolio' : draft?.name}</strong>
        </div>
        <button className="portfolio-terminal-close" onClick={() => navigate('/products/rudra')} aria-label="Close portfolio terminal">×</button>
      </header>

      <main className="portfolio-terminal-canvas">
        {loading && routePortfolioId !== 'new' ? (
          <div className="portfolio-terminal-loading"><ActionSpinner label="Loading portfolio" /></div>
        ) : (
          <div
            ref={portfolioSplitRef}
            className={`portfolio-split-workspace ${isSplitResizing ? 'is-resizing' : ''}`}
            style={{ gridTemplateColumns: `minmax(0, ${leftPanePercent}fr) 10px minmax(0, ${100 - leftPanePercent}fr)` }}
          >
            <section className="portfolio-construction-pane">
              <section className="portfolio-compact-stats" aria-label="Portfolio statistics">
                <div><span>Total amount</span><strong>{currency(terminalStats.totalAmount)}</strong></div>
                <div className={terminalStats.todayPnl < 0 ? 'is-negative' : terminalStats.todayPnl > 0 ? 'is-positive' : ''}><span>Today P&amp;L</span><strong>{currency(terminalStats.todayPnl)}</strong></div>
                <div className={terminalStats.totalPnl < 0 ? 'is-negative' : terminalStats.totalPnl > 0 ? 'is-positive' : ''}><span>Total P&amp;L</span><strong>{currency(terminalStats.totalPnl)}</strong></div>
                <div><span>Stocks</span><strong>{terminalHoldings.filter(item => item.symbol.trim()).length}</strong></div>
                <div><span>Allocation</span><strong>{terminalStats.allocation.toFixed(1)}%</strong></div>
                <div className={terminalStats.unallocated < 0 ? 'is-negative' : ''}><span>Available cash</span><strong>{currency(terminalStats.unallocated)}</strong></div>
              </section>

              <section className="portfolio-holding-list">
                <header>
                  <div><span className="portfolio-definition-kicker">Constituents</span><h2>{terminalHoldings.filter(item => item.symbol.trim()).length} stocks</h2></div>
                  <div className="portfolio-holding-actions">
                    <button type="button" className="portfolio-save-holdings" disabled={saving || Boolean(holdingDraft) || draft?.access_role === 'VIEWER'} onClick={() => void savePortfolioDefinition()}>{saving ? <ActionSpinner label="Saving" compact /> : 'Save holdings'}</button>
                    <button type="button" className="portfolio-add-stock" disabled={saving || draft?.access_role === 'VIEWER'} onClick={addTerminalHolding}>+ Add stock</button>
                  </div>
                </header>
                {selectedHolding && (
                  <section className="portfolio-stock-editor portfolio-construction-stock-editor">
                    <label ref={stockSearchRef} className="portfolio-company-search" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setStockSearchOpen(false); }} onKeyDown={event => {
                      if (event.key === 'Escape') { event.preventDefault(); stockSearchRef.current?.querySelector('input')?.focus(); setStockSearchOpen(false); return; }
                      if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
                      event.preventDefault(); setStockSearchOpen(true);
                      const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('input, button'));
                      const index = items.indexOf(event.target as HTMLElement);
                      items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
                    }}><span>Company</span><input autoFocus autoComplete="off" disabled={saving} aria-expanded={stockSearchOpen && (stockSearchLoading || stockSearchResults.length > 0)} aria-controls="portfolio-company-results" onFocus={() => setStockSearchOpen(true)} placeholder="Search company or symbol" value={stockSearchQuery} onChange={event => {
                      setStockSearchOpen(true);
                      setStockSearchQuery(event.target.value);
                      setHoldingDraft(current => current ? { ...current, symbol: '', name: '', sector: '', exchange: '', current_price: 0, previous_close: 0, quote_as_of: '' } : current);
                    }} />
                      {stockSearchOpen && (stockSearchLoading || stockSearchResults.length > 0) && <div id="portfolio-company-results" className="portfolio-company-matches">
                        {stockSearchLoading && <span><ActionSpinner compact label="Searching companies" /></span>}
                        {!stockSearchLoading && stockSearchResults.map(match => <button type="button" key={`${match.exchange}:${match.symbol}`} onClick={() => chooseStockMatch(match)}><strong>{match.name}</strong><small>{[match.exchange, match.symbol, match.instrument_type].filter(Boolean).join(' · ')}</small></button>)}
                      </div>}
                    </label>
                    <label><span>Quantity</span><input type="number" disabled={saving} min="1" step="1" placeholder="0" value={selectedHolding.quantity || ''} onChange={event => updateTerminalHolding(selectedHolding.id, 'quantity', Number(event.target.value))} /></label>
                    <label><span>Buying price</span><input type="number" disabled={saving} min="0" step="0.01" placeholder="0.00" value={selectedHolding.average_price || ''} onChange={event => updateTerminalHolding(selectedHolding.id, 'average_price', Number(event.target.value))} /></label>
                    <button type="button" className="portfolio-save-stock" aria-label={saving ? 'Saving stock' : 'Save stock'} title="Save stock" aria-busy={saving} disabled={saving} onClick={() => void saveStock()}>
                      {saving
                        ? <ActionSpinner micro showLabel={false} label="Saving stock" />
                        : <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg>}
                    </button>
                    <button type="button" className="portfolio-close-stock-editor" disabled={saving} onClick={closeHoldingEditor} aria-label="Close stock editor">×</button>
                    <div className="portfolio-fetched-stock-data">
                      <span><small>Symbol</small><strong>{selectedHolding.symbol || 'Select a company'}</strong></span>
                      <span><small>Exchange</small><strong>{selectedHolding.exchange || '—'}</strong></span>
                      <span><small>Sector</small><strong>{selectedHolding.sector || '—'}</strong></span>
                      <span><small>Market price</small><strong>{selectedHolding.current_price ? currency(selectedHolding.current_price, selectedHolding.quote_currency) : (quoteLoadingId === selectedHolding.id ? 'Fetching…' : '—')}</strong></span>
                      <span><small>Previous close</small><strong>{selectedHolding.previous_close ? currency(selectedHolding.previous_close, selectedHolding.quote_currency) : '—'}</strong></span>
                    </div>
                  </section>
                )}
              </section>

              <section className="portfolio-constituent-table" aria-label="Portfolio constituents table">
                <div className="portfolio-holding-list-head"><span>Stock</span><span>Quantity</span><span>Buying price</span><span>Last price</span><span>Today P&amp;L</span><span>Total P&amp;L</span></div>
                <div className="portfolio-holding-list-body">
                  {terminalHoldings.map(holding => {
                    const invested = Number(holding.quantity || 0) * Number(holding.average_price || 0);
                    const marketValue = Number(holding.quantity || 0) * Number(holding.current_price || holding.average_price || 0);
                    const multiplier = holding.side === 'SHORT' ? -1 : 1;
                    const totalPnl = (marketValue - invested) * multiplier;
                    const current = Number(holding.current_price || holding.average_price || 0);
                    const todayPnl = Number(holding.quantity || 0) * (current - Number(holding.previous_close || current)) * multiplier;
                    return (
                      <div className={`portfolio-holding-list-row ${holding.id === selectedHoldingId ? 'is-selected' : ''}`} key={holding.id}>
                        <button type="button" className="portfolio-holding-select" disabled={saving || draft?.access_role === 'VIEWER'} onClick={() => openHoldingEditor(holding)}>
                          <span className="portfolio-holding-name"><strong>{holding.symbol || 'NEW STOCK'}</strong><small>{holding.name || 'TradingView details pending'}</small></span>
                          <span>{holding.quantity || '—'}</span>
                          <span>{holding.average_price ? currency(holding.average_price) : '—'}</span>
                          <span>{holding.current_price ? currency(holding.current_price) : 'Pending'}</span>
                          <span className={todayPnl < 0 ? 'is-negative' : todayPnl > 0 ? 'is-positive' : ''}>{currency(todayPnl)}</span>
                          <span className={totalPnl < 0 ? 'is-negative' : totalPnl > 0 ? 'is-positive' : ''}>{currency(totalPnl)}</span>
                        </button>
                        <button type="button" className="portfolio-delete-stock" disabled={saving || draft?.access_role === 'VIEWER'} onClick={() => deleteTerminalHolding(holding.id)} aria-label={`Delete ${holding.symbol || 'stock'}`}>×</button>
                      </div>
                    );
                  })}
                  {!terminalHoldings.length && <button type="button" className="portfolio-stock-empty" disabled={draft?.access_role === 'VIEWER'} onClick={addTerminalHolding}><strong>No stocks added</strong><span>+ Add the first stock</span></button>}
                </div>
              </section>

              {draft?.id && <PortfolioStrategies key={draft.id} portfolioId={draft.id} hasHoldings={Boolean(draft.holdings?.length)} />}
              {draft?.id && <CompletedTrades key={`ledger-${draft.id}`} portfolioId={draft.id} readOnly={draft.access_role === 'VIEWER' || session?.userName === 'demo'} />}

              {terminalStats.unallocated < 0 && <p className="portfolio-allocation-warning">Allocation exceeds portfolio capital by {currency(Math.abs(terminalStats.unallocated))}.</p>}
            </section>

            <div
              className="portfolio-split-resizer"
              role="separator"
              aria-label="Resize portfolio and Maya panes"
              aria-orientation="vertical"
              aria-valuemin={30}
              aria-valuemax={70}
              aria-valuenow={Math.round(leftPanePercent)}
              tabIndex={0}
              title="Drag to resize · Arrow keys adjust · Double-click to reset"
              onPointerDown={startPortfolioSplitResize}
              onPointerMove={event => { if (isSplitResizing) resizePortfolioSplit(event.clientX); }}
              onPointerUp={event => { event.currentTarget.releasePointerCapture(event.pointerId); setIsSplitResizing(false); }}
              onPointerCancel={() => setIsSplitResizing(false)}
              onDoubleClick={() => setLeftPanePercent(50)}
              onKeyDown={event => {
                if (event.key === 'ArrowLeft') { event.preventDefault(); setLeftPanePercent(current => Math.max(30, current - 2)); }
                if (event.key === 'ArrowRight') { event.preventDefault(); setLeftPanePercent(current => Math.min(70, current + 2)); }
                if (event.key === 'Home') { event.preventDefault(); setLeftPanePercent(50); }
              }}
            >
              <span aria-hidden="true" />
              <output>{Math.round(leftPanePercent)}%</output>
            </div>

            <aside className="portfolio-intelligence-pane">
              {draft?.id && <PortfolioMaya portfolioId={draft.id} portfolioName={draft.name}
                holdingId={savedHolding?.id} holdingName={savedHolding?.name || savedHolding?.symbol}
                onPortfolioScope={() => setSelectedHoldingId('')} />}
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
