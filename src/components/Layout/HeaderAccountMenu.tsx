import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useDropdownInteraction } from '@/hooks/useDropdownInteraction';
import './platform-navigation.css';

export default function HeaderAccountMenu({ userName, onNavigate, onLogout }: {
  userName: string;
  onNavigate: (path: string) => void;
  onLogout: () => void;
}) {
  const menu = useDropdownInteraction();
  const location = useLocation();
  const close = () => menu.current?.removeAttribute('open');
  useEffect(close, [location.pathname]);
  const navigate = (event: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    close();
    onNavigate(path);
  };
  return <details ref={menu} className="platform-tools platform-account">
    <summary aria-label={`Account: ${userName}`}>
      <span className="platform-account-avatar" aria-hidden="true">{userName[0]?.toUpperCase() || 'O'}</span>
      <span className="desktop-only">{userName}</span>
      <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m3 6 5 5 5-5" /></svg>
    </summary>
    <div className="platform-tools-menu">
      <div className="platform-menu-heading platform-account-identity"><strong>{userName}</strong><span>Your workspace</span></div>
      <a href="/profile" aria-current={location.pathname === '/profile' ? 'page' : undefined} onClick={event => navigate(event, '/profile')}>View profile</a>
      <button type="button" className="platform-account-logout" onClick={() => { close(); onLogout(); }}>Log out</button>
    </div>
  </details>;
}
