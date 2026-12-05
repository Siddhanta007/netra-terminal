import { useEffect } from 'react';
import { useDropdownInteraction } from '@/hooks/useDropdownInteraction';
import { useLocation } from 'react-router-dom';
import './platform-navigation.css';

interface Props {
  allowedPages: string[];
  canAccessBacktesting: boolean;
  mayaOpen: boolean;
  onNavigate: (path: string) => void;
  onOpenMaya: () => void;
  mobile?: boolean;
  /** Discoverability only; product routes and backend permissions stay protected. */
  publicMode?: boolean;
}

export default function PlatformNavigation({ allowedPages, canAccessBacktesting, mayaOpen, onNavigate, onOpenMaya, mobile = false, publicMode = false }: Props) {
  const location = useLocation();
  const menu = useDropdownInteraction();
  const productsMenu = useDropdownInteraction();
  const closeMenus = () => {
    menu.current?.removeAttribute('open');
    productsMenu.current?.removeAttribute('open');
  };
  useEffect(closeMenus, [location.pathname]);
  const products = [
    { permission: 'trishul', label: 'Trishul', description: 'Quantitative models & strategies', path: '/products/trishul' },
    { permission: 'pinaka', label: 'Pinaka', description: 'Discretionary market analysis', path: '/products/pinaka' },
    { permission: 'portfolio', label: 'Rudra', description: 'Portfolio construction & analysis', path: '/products/rudra' },
  ].filter(product => publicMode || allowedPages.includes(product.permission));
  const chevron = <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m3 6 5 5 5-5" /></svg>;
  const link = (label: string, path: string, description?: string) => <a key={path} href={path}
    className={description ? 'platform-menu-destination' : undefined}
    aria-current={location.pathname === path || location.pathname.startsWith(`${path}/`) ? 'page' : undefined}
    onClick={event => { if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; event.preventDefault(); closeMenus(); onNavigate(path); }}
  >{description ? <><span className="platform-menu-copy"><strong>{label}</strong><small>{description}</small></span><span className="platform-menu-arrow" aria-hidden="true">↗</span></> : label}</a>;
  return <nav className={`platform-navigation${mobile ? ' is-mobile' : ''}`} aria-label={mobile ? 'Mobile navigation' : 'Main navigation'}>
    {(publicMode || allowedPages.includes('home')) && link('Home', '/home')}
    <a className="platform-maya-link" href="/maya" aria-current={location.pathname === '/maya' || mayaOpen ? 'page' : undefined} onClick={event => { if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; event.preventDefault(); closeMenus(); onOpenMaya(); }}>Maya <span aria-hidden="true">✦</span></a>
    {products.length > 0 && <details ref={productsMenu} className="platform-tools" data-active={location.pathname.startsWith('/products/')}>
      <summary>Products {chevron}</summary>
      <div className="platform-tools-menu">
        <div className="platform-menu-heading">Market workspaces</div>
        {products.map(product => link(product.label, product.path, product.description))}
      </div>
    </details>}
    <details ref={menu} className="platform-tools" data-active={location.pathname.startsWith('/tools/')}>
      <summary>Tools {chevron}</summary>
      <div className="platform-tools-menu">
        <div className="platform-menu-heading">Platform tools</div>
        {(publicMode || canAccessBacktesting) && link('Backtesting Engine', '/tools/backtesting', 'Test executable strategies on historical data')}
        {link('Ledger', '/tools/ledger', 'Review trades, records & outcomes')}
      </div>
    </details>
    {link('Who we are', '/about')}
  </nav>;
}
