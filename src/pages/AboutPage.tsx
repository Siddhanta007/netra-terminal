import { Link } from 'react-router-dom';
import type { CSSProperties } from 'react';
import Footer from '../components/Layout/Footer';
import { PageGraphics } from '../components/UI/PageGraphics';
import './about-page.css';

const products = [
  {
    name: 'Trishul', number: '01', color: '#a95f22', path: '/products/trishul',
    method: 'Quantitative strategies',
    title: 'Understand the models behind a strategy.',
    description: 'An instrument-first workspace for statistical and ML strategy packages. Inspect their component models, reported outputs and development status, then keep positions connected to the strategy behind them.',
  },
  {
    name: 'Pinaka', number: '02', color: '#3267b0', path: '/products/pinaka',
    method: 'Discretionary market analysis',
    title: 'Turn what you see into a market you can explain.',
    description: 'Build a market canvas from zones, structures, legs and other observations. Link the objects, describe how they develop and connect strategies and setups to a position. Maya can work from the market context you have recorded.',
  },
  {
    name: 'Rudra', number: '03', color: '#88733f', path: '/products/rudra',
    method: 'Portfolio research & analysis',
    title: 'Study the portfolio as well as its holdings.',
    description: 'Bring holdings, quantities and buying prices into a dedicated portfolio workspace. Review the portfolio or focus on one company, with Maya available for research, news and questions about allocation and risk.',
  },
];

function Arrow({ diagonal = false }: { diagonal?: boolean }) {
  return <span aria-hidden="true">{diagonal ? '↗' : '→'}</span>;
}

export default function AboutPage() {
  return <div className="netra-about">
    <PageGraphics variant="home" opacity={0.65} />
    <main className="netra-about-inner">
      <Link className="na-back" to="/home"><span aria-hidden="true">‹</span> Back to home</Link>
      <header className="na-masthead">
        <h1>Who we are</h1>
        <p>NETRA · AI powered trading engine</p>
      </header>

      <section className="na-intro na-white" aria-labelledby="na-purpose-title">
        <div>
          <span className="na-eyebrow">Why NETRA exists</span>
          <h2 id="na-purpose-title">Market thinking<br />deserves a<br />better workspace.</h2>
        </div>
        <div className="na-intro-copy">
          <p className="na-lead">A chart shows the market. A useful decision also needs your observations, the evidence behind an idea and a way to revisit what happened.</p>
          <p>NETRA began with a trading journal and grew around that need. Today, it brings discretionary analysis, quantitative strategies and portfolio research into dedicated workspaces, connected by Maya, our AI intelligence.</p>
          <p>Our aim is simple: make it easier to capture what matters, examine an idea and keep the reasoning connected to its outcome.</p>
          <Link className="na-button" to="/maya">Meet our AI — Maya <Arrow diagonal /></Link>
        </div>
      </section>

      <section className="na-principles" aria-labelledby="na-approach-title">
        <header className="na-section-heading">
          <span className="na-eyebrow">Our approach</span>
          <h2 id="na-approach-title">Make the thinking visible.</h2>
          <p>A useful analytical engine should help you work with uncertainty and learn from the decisions you make.</p>
        </header>
        <div className="na-principle-grid">
          {[
            ['01', 'Start with evidence.', 'Capture what you observe, distinguish it from an interpretation and add detail when it matters. Leave room for observations that a fixed form cannot express.'],
            ['02', 'Examine the idea.', 'Use specialist perspectives, reference knowledge and relevant research to question your reasoning. Keep missing evidence and uncertainty visible.'],
            ['03', 'Keep the context.', 'Preserve meaningful analysis and connect it to positions and completed trades, so a later review can explain more than a profit or loss.'],
          ].map(([number, title, description]) => <article key={number}><span className="na-number">{number}</span><h3>{title}</h3><p>{description}</p></article>)}
        </div>
      </section>

      <section className="na-maya" aria-labelledby="na-maya-title">
        <div className="na-maya-intro">
          <span className="na-eyebrow">Maya · Shared AI intelligence</span>
          <h2 id="na-maya-title">A conversation.<br />With your work<br />in context.</h2>
          <p>Maya is the intelligence across NETRA. Talk to it directly or use it inside a product, where the context of your work can inform the conversation.</p>
          <Link className="na-text-link" to="/maya">Explore Maya <Arrow diagonal /></Link>
        </div>
        <div className="na-maya-details">
          {[
            ['Specialists for the question', 'Product orchestrators and specialist agents bring different perspectives to market observations, model outputs, portfolios and learning. You can choose an agent directly or start with a question.'],
            ['Evidence when it is needed', 'Knowledge retrieval, chart attachments, recorded trade history and news tools help bring relevant material into the discussion. The answer should make clear what supports it and what remains unknown.'],
            ['Judgment stays with you', 'AI assistance is part of the research process. An explanation, a model output or a suggested strategy still needs evidence, validation and your judgment.'],
          ].map(([title, description]) => <article key={title}><h3>{title}</h3><p>{description}</p></article>)}
        </div>
      </section>

      <section className="na-products na-white" id="about-products" aria-labelledby="na-products-title">
        <header className="na-section-heading">
          <span className="na-eyebrow">Our products</span>
          <h2 id="na-products-title">Different methods.<br />A connected platform.</h2>
          <p>Each product has its own way of studying the market. Shared intelligence and financial records keep the wider picture connected.</p>
        </header>
        <div className="na-product-list">
          {products.map(product => <article key={product.name} style={{ '--na-product': product.color } as CSSProperties}>
            <div className="na-product-name"><span className="na-number">{product.number}</span><h3>{product.name}</h3><span>{product.method}</span></div>
            <div className="na-product-description"><h4>{product.title}</h4><p>{product.description}</p><Link className="na-text-link" to={product.path}>Explore {product.name} <Arrow /></Link></div>
          </article>)}
        </div>
      </section>

      <section className="na-records na-white" aria-labelledby="na-records-title">
        <header className="na-section-heading">
          <span className="na-eyebrow">Beyond one decision</span>
          <h2 id="na-records-title">Keep the reasoning.<br />Review the result.</h2>
          <p>A position belongs with the work that created it. Completed trade records bring financial outcomes into a common ledger, while the product retains its analytical context.</p>
        </header>
        <div className="na-tools-grid">
          <article><span className="na-eyebrow">Shared records</span><h3>Ledger</h3><p>Review completed trades across products and portfolios. Keep entries, exits and outcomes traceable to their source.</p><Link className="na-text-link" to="/tools/ledger">Explore the Ledger <Arrow /></Link></article>
          <article><span className="na-eyebrow">Historical testing · Developing</span><h3>Backtesting Engine</h3><p>A shared workspace for historical datasets and executable strategy tests. Strategy formulation and experimentation stay with the products and research notebooks.</p><Link className="na-text-link" to="/tools/backtesting">Explore the engine <Arrow /></Link></article>
        </div>
        <div className="na-closing"><p>Observe carefully. Question the idea. Learn from the outcome.</p><Link className="na-text-link" to="/home">Explore the platform <Arrow /></Link></div>
      </section>
    </main>
    <Footer accentColor="#586979" />
  </div>;
}
