// Shared site footer. It is full-bleed even when mounted inside a page container.

import type { CSSProperties } from 'react';

export default function Footer({ accentColor = '#4169E1' }: { accentColor?: string }) {
  const year = new Date().getFullYear();
  return (
    <footer className="site-footer" style={{ '--footer-accent': accentColor } as CSSProperties}>
      <div className="site-footer-accent" aria-hidden="true" />
      <div className="site-footer-inner">
        <div className="site-footer-brand">
          <span className="site-footer-mark" aria-hidden="true" />
          <div>
            <strong>NETRA</strong>
            <span>Trading research &amp; execution platform</span>
          </div>
        </div>
        <div className="site-footer-release">
          <span className="site-footer-status" aria-hidden="true" />
          <span>First user release</span>
        </div>
        <div className="site-footer-meta">
          <a
            href="https://www.tradingview.com"
            target="_blank"
            rel="noopener noreferrer"
          >
            TradingView ↗
          </a>
          <span className="site-footer-divider" aria-hidden="true" />
          <span>© {year} NETRA</span>
        </div>
      </div>
    </footer>
  );
}
