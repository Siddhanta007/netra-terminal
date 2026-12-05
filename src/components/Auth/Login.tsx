import { useState, type FormEvent } from 'react';
import { GoogleLogin, type CredentialResponse } from '@react-oauth/google';
import { useLocation } from 'react-router-dom';
import { useNetra } from '../../context/NetraContext';
import { API_BASE } from '../../utils/constants';
import { setAccessToken } from '../../utils/authToken';
import { signInDestination } from '../../utils/authNavigation';
import { PageGraphics } from '../UI/PageGraphics';
import { ActionSpinner } from '../UI/LoadingSpinners';
import type { Session } from '../../types';
import './login.css';

interface LoginResponse {
  user?: string;
  display_name?: string;
  email?: string;
  phone?: string;
  broker?: string;
  role?: string;
  groups?: Session['groups'];
  allowed_models?: string[];
  allowed_pages?: string[];
  allowed_teams?: string[];
  access_token?: string;
  detail?: string;
}

export default function Login() {
  const { sessionInput, setSessionInput, handleAuth, isLoggingIn } = useNetra();
  const location = useLocation();
  const [showPassword, setShowPassword] = useState(false);
  const [providerBusy, setProviderBusy] = useState(false);
  const [error, setError] = useState('');
  const destination = signInDestination(location.pathname, location.search, location.hash);
  const busy = isLoggingIn || providerBusy;

  const finishSignIn = (data: LoginResponse) => {
    if (!data.user) throw new Error(data.detail || 'Sign-in could not be completed.');
    if (data.access_token) setAccessToken(data.access_token);
    const session: Session = {
      userName: data.user, assetName: null, tradeName: null,
      displayName: data.display_name || data.user, email: data.email || '',
      phone: data.phone || '', broker: data.broker || '', role: data.role || 'operator',
      groups: data.groups || [], allowedModels: data.allowed_models || [],
      allowedPages: data.allowed_pages || [], allowedTeams: data.allowed_teams || [],
    };
    localStorage.setItem('netra_session', JSON.stringify(session));
    window.location.replace(destination);
  };

  const providerSignIn = async (path: string, body: Record<string, string>) => {
    if (busy) return;
    setProviderBusy(true);
    setError('');
    try {
      const response = await fetch(`${API_BASE}${path}`, {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await response.json() as LoginResponse;
      if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Sign-in could not be completed.');
      finishSignIn(data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to connect. Please try again.');
    } finally { setProviderBusy(false); }
  };
  const handleGoogleSuccess = (response: CredentialResponse) => {
    if (response.credential) void providerSignIn('/api/auth/google', { token: response.credential });
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError('');
    handleAuth();
  };

  return <section className="signin-page" aria-labelledby="signin-title">
    <PageGraphics variant="home" opacity={0.6} />
    <div className="signin-layout">
      <div className="signin-intro">
        <span className="signin-eyebrow">Your NETRA workspace</span>
        <h1>Research with context.<br /><em>Return with clarity.</em></h1>
        <p>Keep your market analysis, strategies and portfolios connected, with Maya alongside your work.</p>
        <div className="signin-products">
          <div><span>01</span><strong>Trishul</strong><p>Quantitative models &amp; strategies</p></div>
          <div><span>02</span><strong>Pinaka</strong><p>Discretionary market analysis</p></div>
          <div><span>03</span><strong>Rudra</strong><p>Portfolio research &amp; analysis</p></div>
        </div>
        <a href="/home" className="signin-back">← Back to the platform</a>
      </div>
      <div className="signin-card">
        <span className="signin-eyebrow">Welcome to NETRA</span>
        <h2 id="signin-title">Sign in</h2>
        <p>Enter your username and password to continue.</p>
        <form onSubmit={submit}>
          <label htmlFor="signin-username">Username</label>
          <input id="signin-username" name="username" autoComplete="username" required
            value={sessionInput.userName} placeholder="Your username" disabled={busy}
            onChange={event => setSessionInput({ ...sessionInput, userName: event.target.value })} />
          <label htmlFor="signin-password">Password</label>
          <div className="signin-password">
            <input id="signin-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required
              value={sessionInput.password} placeholder="Your password" disabled={busy}
              onChange={event => setSessionInput({ ...sessionInput, password: event.target.value })} />
            <button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword(show => !show)}>{showPassword ? 'Hide' : 'Show'}</button>
          </div>
          {error && <p className="signin-error" role="alert">{error}</p>}
          <button className="signin-primary" type="submit" disabled={busy}>{isLoggingIn ? <ActionSpinner label="Signing in" compact /> : <>Sign in <span aria-hidden="true">↗</span></>}</button>
        </form>
        <div className="signin-divider"><span>or continue with</span></div>
        {import.meta.env.VITE_GOOGLE_CLIENT_ID && <div className="signin-google" style={busy ? { pointerEvents: 'none', opacity: .6 } : undefined}>
          <GoogleLogin onSuccess={handleGoogleSuccess} onError={() => setError('Google sign-in could not be completed. Please try again.')} theme="outline" shape="rectangular" />
        </div>}
        <button className="signin-demo" type="button" disabled={busy} onClick={() => { void providerSignIn('/api/login', { username: 'demo', password: 'demopassword' }); }}>Explore the demo <span aria-hidden="true">→</span></button>
        {providerBusy && <div className="signin-provider-status"><ActionSpinner label="Signing in" compact /></div>}
        <p className="signin-footnote">Browse NETRA freely. Sign in when you’re ready to work.</p>
      </div>
    </div>
  </section>;
}
