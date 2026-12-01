import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import Footer from '@/components/Layout/Footer';
import { PageGraphics } from '@/components/UI/PageGraphics';
import './home-page.css';

type Product = 'pinaka' | 'trishul' | 'portfolio' | 'amya';
interface Props {
  access: Record<Product, boolean>;
  onOpenProduct: (product: Product) => void;
  onStartPinaka: () => void;
  onOpenMaya: () => void;
  onOpenHistory: () => void;
}

const products = [
  {
    id: 'pinaka' as const, name: 'PINAKA', label: 'Observation-led analysis', number: '02',
    color: '#3267b0', tint: '#eef3fa',
    heading: 'Analyse what you observe.',
    description: 'Capture market observations, zones and notes across timeframes. Assess strategies with Maya and keep your analysis connected to position and trade records.',
    action: 'Explore Pinaka',
  },
  {
    id: 'trishul' as const, name: 'TRISHUL', label: 'Quantitative strategies', number: '01',
    color: '#a95f22', tint: '#faf2e9',
    heading: 'Inspect model-driven strategies.',
    description: 'Inspect instrument-specific statistical and ML models, strategy outputs and evaluations. Review the evidence before recording a position.',
    action: 'Explore Trishul',
  },
  {
    id: 'portfolio' as const, name: 'RUDRA', label: 'Portfolio-level perspective', number: '03',
    color: '#88733f', tint: '#f7f4e9',
    heading: 'Analyse the holdings together.',
    description: 'Manage holdings, allocation and performance. Review portfolio strategy results and research your stocks, risk and news with Maya.',
    action: 'Explore Rudra',
  },
].sort((a, b) => a.number.localeCompare(b.number));

function Arrow({ diagonal = false }: { diagonal?: boolean }) {
  return <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    {diagonal ? <path d="M6 18 18 6M6 6h12v12" /> : <path d="M4 12h15m-6-6 6 6-6 6" />}
  </svg>;
}

export default function HomePage({ access, onOpenProduct, onOpenMaya, onOpenHistory }: Props) {
  const page = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!window.location.hash) page.current?.scrollIntoView({ block: 'start', behavior: 'auto' });
  }, []);
  const openProduct = (product: Product) => {
    page.current?.parentElement?.scrollTo({ top: 0, behavior: 'auto' });
    onOpenProduct(product);
  };
  return <div ref={page} className="home-page netra-home">
    <PageGraphics variant="home" opacity={0.8} />
    <div className="netra-home-inner">
      <section className="nh-ai-landing" aria-labelledby="nh-hero-title">
        <h1 id="nh-hero-title">AI powered trading engine</h1>
        <div className="nh-ai-actions"><a href="#netra-overview" className="nh-button nh-button-maya">Explore the platform <Arrow /></a><button type="button" className="nh-button nh-button-outline" onClick={onOpenMaya}>Meet our AI — Maya <Arrow diagonal /></button></div>
        <div className="nh-ai-principles"><span>Market analysis</span><span>Strategy research</span><span>Portfolio intelligence</span></div>
      </section>

      <section id="netra-overview" className="nh-overview nh-surface-white" aria-labelledby="nh-overview-title">
        <header className="nh-section-intro"><div><span className="nh-eyebrow">What is NETRA?</span><h2 id="nh-overview-title">A platform for<br />financial research<br />and analysis.</h2></div><p>NETRA connects market observations, quantitative models and portfolio holdings in one platform. Each product gives you a workspace for its own method of analysis, with shared AI assistance, tools and financial records.</p></header>
        <div className="nh-overview-details">{[
          ['01', 'Dedicated workspaces', 'Use Pinaka for discretionary market analysis, Trishul for model-driven strategies and Rudra for portfolio analysis.'],
          ['02', 'Shared AI intelligence', 'Work with Maya in a standalone conversation or inside a product, using specialist agents, knowledge sources and news.'],
          ['03', 'Connected records and tools', 'Keep product-specific analysis with its positions, review completed trades in the Ledger and explore executable strategy tests in the developing Backtesting Engine.'],
        ].map(([number, title, description]) => <div key={number}><span>{number}</span><h3>{title}</h3><p>{description}</p></div>)}</div>
        <div className="nh-platform-map" aria-label="NETRA platform architecture">
          <div><span className="nh-eyebrow">Product workspaces</span><strong className="nh-map-trishul">Trishul <small>Quantitative strategies</small></strong><strong className="nh-map-pinaka">Pinaka <small>Market observations</small></strong><strong className="nh-map-rudra">Rudra <small>Portfolio analysis</small></strong></div>
          <div className="nh-platform-map-ai"><span className="nh-eyebrow">Shared intelligence</span><strong>Maya</strong><p>Specialist agents, knowledge retrieval, news and conversations available across your workspaces.</p></div>
          <div><span className="nh-eyebrow">Shared tools</span><strong>Ledger <small>Completed trades and outcomes</small></strong><strong>Backtesting Engine <small>Historical strategy testing · Developing</small></strong></div>
        </div>
      </section>

      <section className="nh-maya-preview nh-surface-tint" aria-labelledby="nh-maya-title">
          <header><span className="nh-preview-brand"><span aria-hidden="true">✦</span> MAYA</span><span>Intelligence, across NETRA.</span></header>
          <div className="nh-preview-body">
            <div className="nh-preview-intro"><span className="nh-eyebrow">Our AI intelligence</span><h2 id="nh-maya-title">Maya.<br />Research with context.</h2><p>Explore market observations, question model outputs and understand your portfolio in a conversation. Choose a specialist directly or let Maya route the question, with your workspace evidence available inside each product.</p><button type="button" className="nh-preview-prompt" onClick={onOpenMaya}><span>Meet our AI — Maya</span><Arrow /></button></div>
            <div className="nh-preview-capabilities">{[
              ['01', 'Specialist agents', 'Market structure, regime, strategy and trade review, alongside portfolio and quantitative research agents.'],
              ['02', 'Knowledge, history and news', 'Retrieve reference material, relevant recorded trade history and current news to support the discussion.'],
              ['03', 'Charts and conversations', 'Attach charts and images, ask follow-up questions and return to saved conversations as your research develops.'],
            ].map(([number, title, description]) => <div key={number}><span>{number}</span><div><h3>{title}</h3><p>{description}</p></div></div>)}</div>
          </div>
      </section>

      <section id="netra-products" className="nh-products nh-surface-white" aria-labelledby="nh-products-title">
        <header className="nh-section-intro"><div><span className="nh-eyebrow">Our products</span><h2 id="nh-products-title">Three methods.<br />Dedicated workspaces.</h2></div><p>Choose the product that matches your work: discretionary market reading, quantitative strategy outputs or portfolio analysis. Each has its own workflow and shares Maya and the platform's record-keeping.</p></header>
        <div className="nh-product-grid" aria-label="Product workspaces">{products.map(product => <article key={product.id} className="nh-product" style={{ '--product-color': product.color, '--product-tint': product.tint } as CSSProperties}>
          <div className="nh-product-identity"><span className="nh-eyebrow">{product.label}</span><h3>{product.name}</h3></div>
          <div className="nh-product-body"><h4>{product.heading}</h4><p>{product.description}</p>
            <button type="button" className="nh-product-link" disabled={!access[product.id]} title={!access[product.id] ? 'This workspace is not included in your account access' : undefined} onClick={() => openProduct(product.id)}>{access[product.id] ? product.action : 'Access restricted'}<Arrow /></button>
          </div>
        </article>)}</div>
      </section>
      <section className="nh-foundations nh-surface-white" aria-labelledby="nh-foundations-title">
        <header><span className="nh-eyebrow">Tools</span><h2 id="nh-foundations-title">Testing and trade records.</h2></header>
        <div className="nh-foundation-grid">
          <article className="nh-record"><span className="nh-eyebrow">Shared financial records</span><h3>Ledger</h3><p>Review completed trade records across products and portfolios. Inspect entries, exits, quantities and realised results, with the originating position and strategy kept identifiable.</p>
            <dl className="nh-tool-details"><div><dt>Execution</dt><dd>Entry and exit prices, quantities and timestamps</dd></div><div><dt>Attribution</dt><dd>Portfolio, product, position and strategy</dd></div><div><dt>Outcome</dt><dd>Completed exits and realised P/L</dd></div></dl>
            <button type="button" className="nh-text-link" onClick={onOpenHistory}>Open Ledger <Arrow /></button></article>
          <article className="nh-amya"><div className="nh-amya-heading"><span className="nh-eyebrow">Historical strategy testing</span><span className="nh-development-note">Developing</span></div><h3>Backtesting Engine</h3><p>Import OHLCV datasets, supply an executable strategy and inspect deterministic backtest runs and results. This shared engine tests numerical definitions; strategy development belongs in the products and research notebooks.</p>
            <dl className="nh-tool-details"><div><dt>Data</dt><dd>Imported historical OHLCV datasets</dd></div><div><dt>Definition</dt><dd>Executable entries, exits and risk rules</dd></div><div><dt>Results</dt><dd>Recorded runs, trades and performance metrics</dd></div></dl>
            <button type="button" className="nh-text-link" disabled={!access.amya} onClick={() => openProduct('amya')}>{access.amya ? 'Open backtesting engine' : 'Access restricted'}<Arrow /></button></article>
        </div>
      </section>

    </div>
    <Footer />
  </div>;
}
