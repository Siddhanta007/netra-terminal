import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import HomePage from '../../pages/HomePage';
import AboutPage from '../../pages/AboutPage';
import PlatformNavigation from '../Layout/PlatformNavigation';
import Footer from '../Layout/Footer';
import GlobalOverlay from '../Layout/GlobalOverlay';
import { setRouteDarkMode } from '../../store/slices/uiSlice';
import { canonicalPagePath } from '../../utils/pageRoutes';
import Login from './Login';
import './login.css';

/** Public browsing never mounts a product terminal or waits on private APIs. */
export default function PublicSite() {
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [mobileOpen, setMobileOpen] = useState(false);
  const path = canonicalPagePath(location.pathname);
  useEffect(() => { dispatch(setRouteDarkMode(false)); }, [dispatch]);
  useEffect(() => { setMobileOpen(false); }, [location.pathname]);

  if (path === '/') return <Navigate to="/home" replace />;
  if (!['/home', '/about', '/login'].includes(path)) {
    return <Navigate to={`/login?next=${encodeURIComponent(`${path}${location.search}${location.hash}`)}`} replace />;
  }
  if (path !== location.pathname) return <Navigate to={`${path}${location.search}${location.hash}`} replace />;

  return <div className="public-site">
    <header className="app-navigation public-site-header">
      <div className="public-site-header-main">
        <a href="/home" className="public-site-brand" onClick={event => { event.preventDefault(); navigate('/home'); }}>NETRA</a>
        <div className="public-site-desktop"><PlatformNavigation publicMode allowedPages={[]} canAccessBacktesting={false} mayaOpen={false} onNavigate={navigate} onOpenMaya={() => navigate('/maya')} /></div>
      </div>
      <div className="public-site-header-actions">
        <a className="public-site-signin" href="/login" aria-current={path === '/login' ? 'page' : undefined} onClick={event => { event.preventDefault(); navigate('/login'); }}>Sign in <span aria-hidden="true">↗</span></a>
        <button className="public-site-menu-toggle" type="button" aria-expanded={mobileOpen} aria-controls="public-mobile-nav" aria-label="Toggle navigation" onClick={() => setMobileOpen(open => !open)}>{mobileOpen ? '✕' : '☰'}</button>
      </div>
      {mobileOpen && <div className="public-site-mobile" id="public-mobile-nav"><PlatformNavigation mobile publicMode allowedPages={[]} canAccessBacktesting={false} mayaOpen={false} onNavigate={navigate} onOpenMaya={() => navigate('/maya')} /></div>}
    </header>
    <main className="public-site-content" key={path}>
      {path === '/login' ? <><Login /><Footer accentColor="#756087" /></> : path === '/about' ? <AboutPage /> : <HomePage
        access={{ pinaka: true, trishul: true, portfolio: true, amya: true }}
        onOpenProduct={product => navigate(product === 'portfolio' ? '/products/rudra' : product === 'amya' ? '/tools/backtesting' : `/products/${product}`)}
        onStartPinaka={() => navigate('/products/pinaka')}
        onOpenMaya={() => navigate('/maya')}
        onOpenHistory={() => navigate('/tools/ledger')}
      />}
    </main>
    <GlobalOverlay />
  </div>;
}
