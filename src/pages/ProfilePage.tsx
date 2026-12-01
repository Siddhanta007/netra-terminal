import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useNetra } from '../context/NetraContext';
import { useNetraUtils } from '../hooks/useNetraUtils';
import { API_BASE } from '../utils/constants';
import type { Session } from '../types';
import ToolPageShell from '../components/Layout/ToolPageShell';
import { ActionSpinner } from '../components/UI/LoadingSpinners';
import './profile-page.css';

const ACCENT = '#5b708b';
type Profile = { displayName: string; email: string; phone: string; broker: string };
type ProfileResponse = {
  display_name?: string; displayName?: string; username?: string;
  email?: string; phone?: string; broker?: string; role?: string;
  groups?: Session['groups']; allowed_models?: string[]; allowed_pages?: string[]; allowed_teams?: string[];
};
type UsageResponse = {
  model_calls?: number; total_tokens?: number; retrieval_tokens?: number;
  llm_input_tokens?: number; input_tokens?: number; llm_output_tokens?: number; output_tokens?: number;
  estimated_cost_usd?: number | null; priced_calls?: number; estimated_token_calls?: number;
};
type StatsResponse = { metrics?: { trades?: number; wins?: number; losses?: number; win_rate?: number | null; net_pnl?: number; avg_r?: number | null } };

function useAccountResource<T>(path: string | null) {
  const { getAuthHeaders } = useNetraUtils();
  const headers = useRef(getAuthHeaders);
  headers.current = getAuthHeaders;
  const [result, setResult] = useState<{ path: string; data: T } | null>(null);
  const [loading, setLoading] = useState(Boolean(path));
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!path) { setLoading(false); return; }
    const controller = new AbortController();
    setLoading(true);
    setError('');
    fetch(`${API_BASE}${path}`, { headers: headers.current(), signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error(response.status === 401 ? 'Your sign-in has expired. Please sign in again.' : 'This information could not be loaded.');
        return response.json() as Promise<T>;
      })
      .then(data => { if (!controller.signal.aborted) setResult({ path, data }); })
      .catch(cause => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'This information could not be loaded.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [path, revision]);
  return { data: result?.path === path ? result.data : null, loading, error, retry: () => setRevision(value => value + 1) };
}

function ResourceError({ message, retry }: { message: string; retry: () => void }) {
  return <div className="account-resource-error" role="alert"><span>{message}</span><button type="button" onClick={retry}>Try again <span aria-hidden="true">↻</span></button></div>;
}

function profileFrom(source: ProfileResponse, fallback: Session | null): Profile {
  return {
    displayName: source.display_name || source.displayName || source.username || fallback?.displayName || fallback?.userName || '',
    email: source.email ?? fallback?.email ?? '', phone: source.phone ?? fallback?.phone ?? '', broker: source.broker ?? fallback?.broker ?? '',
  };
}

function withProfile(session: Session, source: ProfileResponse, values: Profile): Session {
  return { ...session, ...values, role: source.role ?? session.role, groups: source.groups ?? session.groups,
    allowedModels: source.allowed_models ?? session.allowedModels, allowedPages: source.allowed_pages ?? session.allowedPages,
    allowedTeams: source.allowed_teams ?? session.allowedTeams };
}

const count = (value: number | undefined) => typeof value === 'number' && Number.isFinite(value) ? value.toLocaleString('en-IN') : '—';
const compact = (value: number | undefined) => typeof value === 'number' && Number.isFinite(value) ? new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(value) : '—';
const percent = (value: number | null | undefined) => typeof value === 'number' && Number.isFinite(value) ? `${value.toFixed(1)}%` : '—';
const money = (value: number | undefined) => typeof value === 'number' && Number.isFinite(value) ? `${value < 0 ? '−' : value > 0 ? '+' : ''}₹${Math.abs(value).toLocaleString('en-IN', { maximumFractionDigits: 0 })}` : '—';

const PRODUCTS = [
  { id: 'trishul', name: 'Trishul', description: 'Quantitative models & strategies', color: '#a45e26', path: '/products/trishul' },
  { id: 'pinaka', name: 'Pinaka', description: 'Market observations & analysis', color: '#386da9', path: '/products/pinaka' },
  { id: 'portfolio', name: 'Rudra', description: 'Portfolios & investment research', color: '#887445', path: '/products/rudra' },
];

export default function ProfilePage() {
  const { session, setSession, showToast } = useNetra();
  const { getAuthHeaders } = useNetraUtils();
  const navigate = useNavigate();
  const username = session?.userName || '';
  const base = username ? `/api/users/${encodeURIComponent(username)}` : null;
  const account = useAccountResource<ProfileResponse>(base ? `${base}/profile` : null);
  const usage = useAccountResource<UsageResponse>(base ? `${base}/ai-usage` : null);
  const activity = useAccountResource<StatsResponse>(base ? `${base}/stats?model_id=all&range=all` : null);
  const [draft, setDraft] = useState<Profile>(() => profileFrom({}, session));
  const [saved, setSaved] = useState<Profile>(() => profileFrom({}, session));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [savedMessage, setSavedMessage] = useState('');
  const latest = useRef({ session, setSession });
  latest.current = { session, setSession };

  useEffect(() => {
    if (!account.data || latest.current.session?.userName !== username) return;
    const values = profileFrom(account.data, latest.current.session);
    setDraft(values); setSaved(values); setSaveError(''); setSavedMessage('');
    latest.current.setSession(withProfile(latest.current.session, account.data, values));
  }, [account.data, username]);

  const dirty = Object.keys(draft).some(key => draft[key as keyof Profile] !== saved[key as keyof Profile]);
  const update = (key: keyof Profile, value: string) => {
    setDraft(previous => ({ ...previous, [key]: value })); setSavedMessage(''); setSaveError('');
  };
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!username || !dirty || saving || !draft.displayName.trim()) return;
    const values = { ...draft, displayName: draft.displayName.trim(), email: draft.email.trim(), phone: draft.phone.trim(), broker: draft.broker.trim() };
    setSaving(true); setSaveError(''); setSavedMessage('');
    try {
      const response = await fetch(`${API_BASE}${base}/profile`, {
        method: 'PATCH', headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ display_name: values.displayName, email: values.email, phone: values.phone, broker: values.broker }),
      });
      if (!response.ok) throw new Error('Your changes could not be saved. Please try again.');
      const data: ProfileResponse = await response.json();
      const next = profileFrom({ ...data, display_name: data.display_name ?? values.displayName,
        email: data.email ?? values.email, phone: data.phone ?? values.phone, broker: data.broker ?? values.broker }, latest.current.session);
      if (latest.current.session?.userName !== username) return;
      latest.current.setSession(withProfile(latest.current.session, data, next));
      setDraft(next); setSaved(next); setSavedMessage('Changes saved.'); showToast('Profile saved');
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : 'Your changes could not be saved. Please try again.');
    } finally { setSaving(false); }
  };

  const role = session?.role || 'Member';
  const allAccess = role.toLowerCase() === 'admin' || session?.allowedPages?.includes('*');
  const products = PRODUCTS.filter(product => allAccess || session?.allowedPages?.includes(product.id) || (product.id === 'portfolio' && session?.allowedPages?.includes('rudra')));
  const tiers = allAccess || session?.allowedModels?.includes('*') ? 'All model tiers' : session?.allowedModels?.join(', ') || 'No model tiers assigned';
  const teams = allAccess || session?.allowedTeams?.includes('*') ? 'All teams' : session?.allowedTeams?.join(', ') || 'No teams assigned';
  const groups = session?.groups?.map(group => group.group_name || group.group_key) || [];
  const identity = saved.displayName || username || 'Your account';
  const initials = identity.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
  const metrics = activity.data?.metrics;
  const ai = usage.data;

  return <ToolPageShell className="account-page" graphic="profile" accent={ACCENT} background="#fff" title="Profile"
    description="Your account, workspaces and activity across NETRA." onBack={() => navigate('/home')}>
    <section className="account-details account-surface" aria-labelledby="account-details-title">
      <div className="account-identity">
        <span className="account-eyebrow">Your NETRA account</span>
        <div className="account-monogram" aria-hidden="true">{initials || 'N'}</div>
        <h2 id="account-details-title">{identity}</h2>
        <p className="account-handle">@{username || '—'}</p>
        <span className="account-role">{role}</span>
        <p className="account-identity-note">One account for your research, conversations and workspaces.</p>
      </div>
      <form className="account-form" onSubmit={save} aria-busy={saving || account.loading}>
        <div className="account-section-heading"><div><span className="account-eyebrow">01 / Account details</span><h3>Make it yours.</h3></div>{account.loading && <ActionSpinner micro label="Loading account" />}</div>
        {account.error && <ResourceError message={account.error} retry={account.retry} />}
        <fieldset disabled={saving || account.loading} className="account-fields">
          <label htmlFor="account-display-name"><span>Display name</span><input id="account-display-name" name="displayName" autoComplete="name" required maxLength={120} value={draft.displayName} onChange={event => update('displayName', event.target.value)} placeholder="Your name" /></label>
          <label htmlFor="account-email"><span>Email address <small>Optional</small></span><input id="account-email" name="email" type="email" autoComplete="email" value={draft.email} onChange={event => update('email', event.target.value)} placeholder="you@example.com" /></label>
          <label htmlFor="account-phone"><span>Phone number <small>Optional</small></span><input id="account-phone" name="phone" type="tel" autoComplete="tel" value={draft.phone} onChange={event => update('phone', event.target.value)} placeholder="Add a phone number" /></label>
          <label htmlFor="account-broker"><span>Broker / platform <small>Optional</small></span><input id="account-broker" name="broker" value={draft.broker} onChange={event => update('broker', event.target.value)} placeholder="e.g. Zerodha, Dhan" /></label>
        </fieldset>
        {saveError && <p className="account-save-error" role="alert">{saveError}</p>}
        <div className="account-form-actions"><span aria-live="polite">{savedMessage || (dirty ? 'You have unsaved changes.' : 'Your username stays the same.')}</span>
          <button type="submit" className="account-save" disabled={!dirty || !draft.displayName.trim() || saving || account.loading}>{saving ? <ActionSpinner micro label="Saving" /> : <>Save changes <span aria-hidden="true">↗</span></>}</button>
        </div>
      </form>
    </section>

    <div className="account-overview-grid">
      <section className="account-access account-surface" aria-labelledby="account-access-title">
        <div className="account-section-heading"><div><span className="account-eyebrow">02 / Workspace access</span><h2 id="account-access-title">Your place in NETRA.</h2></div><span className="account-readonly">Account permissions</span></div>
        <div className="account-product-links">
          {products.map(product => <a key={product.id} href={product.path} onClick={event => { if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; event.preventDefault(); navigate(product.path); }}>
            <strong style={{ color: product.color }}>{product.name}<span aria-hidden="true">↗</span></strong><span>{product.description}</span>
          </a>)}
          {!products.length && <p className="account-empty">No product access has been assigned to this account.</p>}
        </div>
        <dl className="account-permissions"><div><dt>Model access</dt><dd>{tiers}</dd></div><div><dt>Teams</dt><dd>{teams}</dd></div><div><dt>Groups</dt><dd>{groups.length ? groups.join(', ') : 'No groups assigned'}</dd></div></dl>
      </section>

      <section className="account-maya account-surface" aria-labelledby="account-maya-title" aria-busy={usage.loading}>
        <div className="account-section-heading"><div><span className="account-eyebrow">03 / Maya usage</span><h2 id="account-maya-title">Intelligence, accounted for.</h2></div>{usage.loading && <ActionSpinner micro label="Loading usage" />}</div>
        {usage.error && <ResourceError message={usage.error} retry={usage.retry} />}
        <div className="account-ai-metrics"><div><span>Model calls</span><strong>{count(ai?.model_calls)}</strong></div><div><span>Total tokens</span><strong title={count(ai?.total_tokens)}>{compact(ai?.total_tokens)}</strong></div></div>
        <dl className="account-usage-breakdown"><div><dt>Input tokens</dt><dd>{count(ai?.llm_input_tokens ?? ai?.input_tokens)}</dd></div><div><dt>Output tokens</dt><dd>{count(ai?.llm_output_tokens ?? ai?.output_tokens)}</dd></div><div><dt>Retrieval tokens</dt><dd>{count(ai?.retrieval_tokens)}</dd></div></dl>
        <div className="account-ai-cost"><div><span>Estimated cost</span><small>{ai ? `${count(ai.priced_calls ?? 0)} of ${count(ai.model_calls ?? 0)} calls priced` : 'Provider pricing, where available'}</small></div><strong>{typeof ai?.estimated_cost_usd === 'number' ? `$${ai.estimated_cost_usd.toFixed(4)}` : '—'}</strong></div>
      </section>
    </div>

    <section className="account-activity account-surface" aria-labelledby="account-activity-title" aria-busy={activity.loading}>
      <div className="account-section-heading"><div><span className="account-eyebrow">04 / Recorded activity</span><h2 id="account-activity-title">The work you can look back on.</h2></div>
        <div className="account-activity-actions">{activity.loading && <ActionSpinner micro label="Loading activity" />}<a href="/tools/ledger" onClick={event => { if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; event.preventDefault(); navigate('/tools/ledger'); }}>View Ledger <span aria-hidden="true">↗</span></a></div>
      </div>
      {activity.error && <ResourceError message={activity.error} retry={activity.retry} />}
      <dl className="account-trade-metrics">
        <div><dt>Recorded trades</dt><dd>{count(metrics?.trades)}</dd><small>{metrics ? `${count(metrics.wins)} ${metrics.wins === 1 ? 'win' : 'wins'} · ${count(metrics.losses)} ${metrics.losses === 1 ? 'loss' : 'losses'}` : 'Across your trading records'}</small></div>
        <div><dt>Win rate</dt><dd>{percent(metrics?.win_rate)}</dd><small>Recorded outcomes</small></div>
        <div><dt>Net P&amp;L</dt><dd className={typeof metrics?.net_pnl === 'number' && metrics.net_pnl < 0 ? 'is-negative' : ''}>{money(metrics?.net_pnl)}</dd><small>All available history</small></div>
        <div><dt>Average R</dt><dd>{typeof metrics?.avg_r === 'number' ? `${metrics.avg_r.toFixed(2)}R` : '—'}</dd><small>Where risk is recorded</small></div>
      </dl>
    </section>
  </ToolPageShell>;
}
