import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSelector } from 'react-redux';
import ReactMarkdown from 'react-markdown';
import { useNetraUtils } from '@/hooks/useNetraUtils';
import { API_BASE } from '@/utils/constants';
import type { RootState } from '@/store';
import { prepareAIJournalOutput } from './aiResponsePresentation';
import { buildAttachmentContext, isImageAttachment } from './attachmentContext';
import {
  STRATEGY_SELECTIONS_CHANGED_EVENT,
  type StrategyActivity,
  type StrategySelectionResponse,
} from '@/features/strategies/StrategySelection';
import {
  EXECUTION_EVENTS_CHANGED_EVENT,
  EXECUTION_EVENT_CORRECT_EVENT,
  type ExecutionEvent,
  type ExecutionResponse,
} from '@/features/pinaka/state/executionActivity';
import { ActionSpinner } from '@/components/UI/LoadingSpinners';
import './terminal-workspace.css';

type Event = {
  id: string;
  kind: 'message' | 'workflow' | 'activity';
  role?: string;
  text?: string;
  name?: string;
  output?: Record<string, unknown>;
  inputs?: object;
  agents_invoked?: string[];
  reasoning_steps?: unknown;
  evidence?: unknown;
  setup_focus?: { name: string; setup_id: string; market_revision: number };
  card_focus?: { object_ids: string[]; names: string[]; market_revision: number };
  created_at: string;
};

type MemoryEvent = {
  id: string;
  kind: 'state_snapshot' | 'agent_output';
  group: string;
  label: string;
  version: number;
  status: 'CURRENT' | 'SUPERSEDED' | 'STALE';
  summary?: string;
  payload?: {
    objects?: Array<{id: string; type: string; name: string; timeframe: string; status: string; notes?: string; properties?: Record<string, unknown>; interactions?: Array<{id: string; label: string; chartTime: string; evidence: string}>}>;
    relationships?: Array<{id: string; type: string; sourceId: string; targetId: string; priority?: string; status?: string}>;
    observations?: Array<{
      id?: string;
      dimensionId?: string;
      dimensionName?: string;
      group?: string;
      timeframe?: string;
      value?: string;
      objectRef?: string;
      note?: string;
    }>;
    zones?: Array<{
      zoneId?: string;
      sourceTimeframe?: string;
      role?: string | null;
      zone?: {
        family?: string | null;
        type?: string | null;
        lowerPrice?: string | null;
        upperPrice?: string | null;
      };
    }>;
  };
  created_at: string;
};

export const MAYA_AGENT_EVENTS_CHANGED_EVENT = 'netra:maya-agent-events-changed';
interface Props {
  sessionId: string;
  header: ReactNode;
  summaryBar: ReactNode;
  controls: ReactNode | ((busy: boolean) => ReactNode);
  actionRail: (draft: string, clearDraft: () => void, invoke?: (agentId: string, instruction: string, label: string) => void, busy?: boolean) => ReactNode;
  attachments: File[];
  visualContext: string | null;
  onAddAttachments: (files: File[]) => void;
  onRemoveAttachment: (index: number) => void;
  activeAgent?: string | null;
  workspace?: 'pinaka' | 'portfolio' | 'trishul';
  packageId?: string;
  packageVersion?: string;
  activityEvents?: Event[];
  holdingId?: string | null;
  canvasContent?: ReactNode;
  canvasRevision?: unknown;
  canvasHeader?: (state: { clear: () => void; clearing: boolean; canClear: boolean }) => ReactNode;
  emptyState?: (compose: (message: string) => void) => ReactNode;
  integratedComposer?: boolean;
  cardFocus?: { object_ids: string[]; market_revision: number };
  setupFocus?: { setup_id: string; market_revision: number };
  focusPending?: boolean;
}

export default function TerminalAI({ sessionId, header, summaryBar, controls, actionRail, attachments, visualContext, onAddAttachments, onRemoveAttachment, activeAgent, workspace = 'pinaka', holdingId, packageId, packageVersion, activityEvents = [], canvasContent, canvasRevision, canvasHeader, emptyState, integratedComposer = false, cardFocus, setupFocus, focusPending = false }: Props) {
  const { getAuthHeaders, getActiveModel } = useNetraUtils();
  const modelConfig = useSelector((state: RootState) => state.model.modelConfig);
  const [events, setEvents] = useState<Event[]>([]);
  const [strategyEvents, setStrategyEvents] = useState<StrategyActivity[]>([]);
  const [executionEvents, setExecutionEvents] = useState<ExecutionEvent[]>([]);
  const [memoryEvents, setMemoryEvents] = useState<MemoryEvent[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [clearing, setClearing] = useState(false);
  const [deletingActivity, setDeletingActivity] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [pendingTurn, setPendingTurn] = useState<{ id: string; text: string; startedAt: number; agentLabel?: string } | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const feed = useRef<HTMLDivElement>(null);
  const attachmentInput = useRef<HTMLInputElement>(null);
  const composerInput = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (setupFocus?.setup_id) composerInput.current?.focus();
  }, [setupFocus?.setup_id]);
  const mounted = useRef(true);
  const sending = useRef(false);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const base = `${API_BASE}/api/${workspace === 'trishul' ? 'trishul/instruments' : workspace === 'portfolio' ? 'portfolios' : 'logs'}/${encodeURIComponent(sessionId)}/ai`;
  const request = async (path = '', body?: object, method = body ? 'POST' : 'GET') => {
    const response = await fetch(base + path, { method, headers: getAuthHeaders({ 'Content-Type': 'application/json' }), ...(body ? { body: JSON.stringify(body) } : {}) });
    const data = await response.json();
    if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Unable to save terminal AI activity.');
    if (mounted.current) setEvents(data.events || []);
  };
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => {
    queue.current = queue.current.catch(() => {}).then(async () => {
      try {
        if (mounted.current) setError('');
        await request();
      } catch (err) { if (mounted.current) setError((err as Error).message); }
      finally { if (mounted.current) setLoading(false); }
    });
  }, [retry]);
  useEffect(() => {
    const syncAgentEvents = (event: globalThis.Event) => {
      const detail = (event as CustomEvent<{ sessionId?: string; portfolioId?: string; events?: Event[] }>).detail;
      if ((workspace === 'portfolio' ? detail?.portfolioId : detail?.sessionId) === sessionId && Array.isArray(detail.events)) setEvents(detail.events);
    };
    const eventName = workspace === 'portfolio' ? 'netra:portfolio-analysis-completed' : MAYA_AGENT_EVENTS_CHANGED_EVENT;
    window.addEventListener(eventName, syncAgentEvents);
    return () => window.removeEventListener(eventName, syncAgentEvents);
  }, [sessionId, workspace]);
  useEffect(() => {
    if (workspace !== 'pinaka') return;
    const controller = new AbortController();
    const loadActivity = async () => {
      try {
        const [strategyResponse, executionResponse, memoryResponse] = await Promise.all([
          fetch(`${API_BASE}/api/logs/${encodeURIComponent(sessionId)}/strategy`, { headers: getAuthHeaders(), signal: controller.signal }),
          fetch(`${API_BASE}/api/logs/${encodeURIComponent(sessionId)}/execution-events`, { headers: getAuthHeaders(), signal: controller.signal }),
          fetch(`${API_BASE}/api/logs/${encodeURIComponent(sessionId)}/memory`, { headers: getAuthHeaders(), signal: controller.signal }),
        ]);
        const strategyBody = await strategyResponse.json().catch(() => ({}));
        const executionBody = await executionResponse.json().catch(() => ({}));
        const memoryBody = await memoryResponse.json().catch(() => ({}));
        if (!strategyResponse.ok) throw new Error(strategyBody.detail || `Strategy activity HTTP ${strategyResponse.status}`);
        if (!executionResponse.ok) throw new Error(executionBody.detail || `Execution activity HTTP ${executionResponse.status}`);
        if (!memoryResponse.ok) throw new Error(memoryBody.detail || `Memory ledger HTTP ${memoryResponse.status}`);
        if (mounted.current) {
          setStrategyEvents(Array.isArray(strategyBody.events) ? strategyBody.events : []);
          setExecutionEvents(Array.isArray(executionBody.events) ? executionBody.events : []);
          setMemoryEvents(Array.isArray(memoryBody.events) ? memoryBody.events : []);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (mounted.current) setError((err as Error).message);
      }
    };
    void loadActivity();
    const syncStrategies = (event: globalThis.Event) => {
      const detail = (event as CustomEvent<StrategySelectionResponse>).detail;
      if (detail && Array.isArray(detail.events)) setStrategyEvents(detail.events);
    };
    const syncExecution = (event: globalThis.Event) => {
      const detail = (event as CustomEvent<ExecutionResponse>).detail;
      if (detail && Array.isArray(detail.events)) setExecutionEvents(detail.events);
    };
    const syncMemory = (event: globalThis.Event) => {
      const detail = (event as CustomEvent<{ sessionId?: string; events?: MemoryEvent[] }>).detail;
      if (detail?.sessionId !== sessionId) return;
      if (Array.isArray(detail.events)) { setMemoryEvents(detail.events); return; }
      // Market Save announces its committed revision. Read the saved timeline,
      // never the operator's working graph or the current editor fields.
      void fetch(`${API_BASE}/api/logs/${encodeURIComponent(sessionId)}/memory`, {headers:getAuthHeaders(),signal:controller.signal})
        .then(async response=>{
          const body=await response.json();
          if(!response.ok)throw new Error(body.detail||'Could not refresh saved market history');
          if(mounted.current&&!controller.signal.aborted)setMemoryEvents(Array.isArray(body.events)?body.events:[]);
        })
        .catch(err=>{if(!controller.signal.aborted&&mounted.current)setError((err as Error).message);});
    };
    window.addEventListener(STRATEGY_SELECTIONS_CHANGED_EVENT, syncStrategies);
    window.addEventListener(EXECUTION_EVENTS_CHANGED_EVENT, syncExecution);
    window.addEventListener('netra:authoritative-memory-changed', syncMemory);
    return () => {
      controller.abort();
      window.removeEventListener(STRATEGY_SELECTIONS_CHANGED_EVENT, syncStrategies);
      window.removeEventListener(EXECUTION_EVENTS_CHANGED_EVENT, syncExecution);
      window.removeEventListener('netra:authoritative-memory-changed', syncMemory);
    };
  }, [sessionId, getAuthHeaders, retry, workspace]);
  useEffect(() => { if (feed.current) feed.current.scrollTop = feed.current.scrollHeight; }, [events.length, strategyEvents.length, executionEvents.length, memoryEvents.length, pendingTurn?.id, activeAgent, canvasRevision]);
  useEffect(() => {
    if (!pendingTurn && !activeAgent) { setElapsedSeconds(0); return; }
    const startedAt = pendingTurn?.startedAt || Date.now();
    const tick = () => setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [pendingTurn?.startedAt, activeAgent]);
  const send = async (agentId?: string, instruction?: string, agentLabel?: string) => {
    const message = draft.trim() || instruction?.trim() || '';
    if (!message || sending.current || loading || clearing || activeAgent || focusPending) return;
    sending.current = true;
    setBusy(true); setError('');
    const pending = { id: `pending-${Date.now()}`, text: message, startedAt: Date.now(), agentLabel: agentLabel || (integratedComposer ? 'PINAKA' : undefined) };
    setDraft('');
    setPendingTurn(pending);
    const { provider, model_id } = getActiveModel();
    try {
      const attachmentContext = await buildAttachmentContext(attachments, visualContext);
      await queue.current;
      const focus = setupFocus ? { setup_focus: setupFocus } : cardFocus ? { card_focus: cardFocus } : {};
      await request('/messages', { message, agent_id: agentId || undefined, attachment_context: attachmentContext, ...focus, provider, llm_config: { ...modelConfig, model_id }, ...(workspace === 'portfolio' ? { holding_id: holdingId || null } : workspace === 'trishul' ? { package_id: packageId || null, package_version: packageVersion || null } : {}) });
    } catch (err) {
      if (mounted.current) {
        setError((err as Error).message);
        setDraft(current => current || message);
      }
    } finally {
      sending.current = false;
      if (mounted.current) { setBusy(false); setPendingTurn(null); }
    }
  };
  const clearHistory = async () => {
    if (clearing || busy) return;
    setClearing(true); setError('');
    try {
      await queue.current;
      await request('', undefined, 'DELETE');
    } catch (err) { if (mounted.current) setError((err as Error).message); }
    finally { if (mounted.current) setClearing(false); }
  };
  const deleteActivity = async (kind: 'strategy' | 'execution', id: string) => {
    if (deletingActivity) return;
    setDeletingActivity(id);
    setError('');
    try {
      const path = kind === 'strategy' ? `strategy/events/${encodeURIComponent(id)}` : `execution-events/${encodeURIComponent(id)}`;
      const response = await fetch(`${API_BASE}/api/logs/${encodeURIComponent(sessionId)}/${path}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.detail || `HTTP ${response.status}`);
      if (kind === 'strategy') {
        setStrategyEvents(Array.isArray(body.events) ? body.events : []);
        window.dispatchEvent(new CustomEvent(STRATEGY_SELECTIONS_CHANGED_EVENT, { detail: body }));
      } else {
        setExecutionEvents(Array.isArray(body.events) ? body.events : []);
        window.dispatchEvent(new CustomEvent(EXECUTION_EVENTS_CHANGED_EVENT, { detail: body }));
      }
    } catch (err) {
      if (mounted.current) setError((err as Error).message);
    } finally {
      if (mounted.current) setDeletingActivity(null);
    }
  };
  const visibleEvents = [...events.filter(event => event.kind === 'message' || event.output?.response_version === 'MAYA_TERMINAL_RESPONSE_V1'), ...activityEvents];
  const timeline = useMemo(() => [
    ...visibleEvents.map(event => ({ type: 'ai' as const, at: event.created_at, event })),
    ...memoryEvents.filter(event => event.kind === 'state_snapshot').map(event => ({ type: 'memory' as const, at: event.created_at, event })),
    ...strategyEvents.map(event => ({ type: 'strategy' as const, at: event.created_at, event })),
    ...executionEvents.filter(event => event.status !== 'SUPERSEDED').map(event => ({ type: 'execution' as const, at: event.recorded_at || event.occurred_at, event })),
  ].sort((left, right) => timestamp(left.at) - timestamp(right.at)), [visibleEvents, memoryEvents, strategyEvents, executionEvents]);
  return <div className="terminal-ai-panel">
    {header}
    <div className="terminal-ai-feed" ref={feed} aria-label={`${workspace} Maya conversation`}>
      <div className="terminal-ai-canvas-sticky">
        {summaryBar}
        {canvasHeader
          ? canvasHeader({ clear: () => { void clearHistory(); }, clearing, canClear: !loading && !clearing && !busy && events.length > 0 })
          : <div className="terminal-ai-canvas-head"><span>Maya</span><button type="button" disabled={clearing || busy || !events.length} onClick={() => { void clearHistory(); }}>{clearing ? 'Clearing…' : 'Clear Maya history'}</button></div>}
      </div>
      {loading && <div className="terminal-ai-working" role="status"><span>Loading conversation</span><ActionSpinner compact showLabel={false} label="Maya is working" /></div>}
      {!loading && !timeline.length && !canvasContent && !pendingTurn && !activeAgent && (emptyState
        ? emptyState(message => { setDraft(message); composerInput.current?.focus(); })
        : <div className="terminal-ai-empty"><h2>Your Maya canvas is ready.</h2><p>Select a strategy, record a live event, run a specialist agent, or ask Maya a question. Everything will appear here in order.</p></div>)}
      {timeline.map(item => {
        if (item.type === 'memory') return <MemoryTimelineEntry key={`memory-${item.event.id}`} event={item.event} />;
        if (item.type === 'strategy') return <StrategyTimelineEntry key={`strategy-${item.event.id}`} event={item.event} deleting={deletingActivity === item.event.id} onDelete={() => { void deleteActivity('strategy', item.event.id); }} />;
        if (item.type === 'execution') return <ExecutionTimelineEntry key={`execution-${item.event.id}`} event={item.event} deleting={deletingActivity === item.event.id} onEdit={() => window.dispatchEvent(new CustomEvent(EXECUTION_EVENT_CORRECT_EVENT, { detail: item.event }))} onDelete={() => { void deleteActivity('execution', item.event.id); }} />;
        const event = item.event;
        return <article key={`ai-${event.id}`} className={`terminal-ai-entry ${event.role === 'user' ? 'is-operator' : 'is-maya'} ${event.kind === 'workflow' ? 'is-workflow' : ''}`}>
          <header>
            <span className="terminal-ai-entry-identity">
              <strong>{event.kind === 'activity' || event.kind === 'workflow' ? event.name : event.role === 'user' ? 'You' : 'Maya'}</strong>
              {event.card_focus && <small title={`${event.card_focus.names.join(', ')} · Revision ${event.card_focus.market_revision}`}>{event.card_focus.names.length} canvas {event.card_focus.names.length === 1 ? 'card' : 'cards'}</small>}
              {event.setup_focus && <small title={`${event.setup_focus.setup_id} · Revision ${event.setup_focus.market_revision}`}>Setup · {event.setup_focus.name}</small>}
              {event.kind === 'workflow' && <small>{event.output?.result_type === 'portfolio_notebook' ? 'Strategy run' : 'Specialist'}</small>}
            </span>
            <time dateTime={event.created_at}>{localTime(event.created_at)}</time>
          </header>
          {event.kind === 'workflow'
            ? event.output?.result_type === 'portfolio_notebook' ? <NotebookRunReply output={event.output} /> : <WorkflowReply name={event.name || 'AI'} output={event.output || {}} />
            : event.role === 'ai'
              ? <ChatReply event={event} />
              : <div className="terminal-ai-prose"><ReactMarkdown>{event.text || ''}</ReactMarkdown></div>}
        </article>;
      })}
      {canvasContent}
      {pendingTurn && <article className="terminal-ai-entry is-operator is-pending" aria-label="Sending message">
        <header><strong>You</strong><small>Sending</small></header>
        <div className="terminal-ai-prose"><ReactMarkdown>{pendingTurn.text}</ReactMarkdown></div>
      </article>}
      {(pendingTurn || activeAgent) && <div className="terminal-ai-working is-agent-activity" role="status" aria-live="polite">
        <div className="terminal-ai-working-line">
          <ActionSpinner micro showLabel={false} label="Maya is working" />
          <strong>{pendingTurn ? (pendingTurn.agentLabel ? `${pendingTurn.agentLabel} is responding` : 'Maya is analysing your message') : `${activeAgent} agent is analysing`}</strong>
          <time>{elapsedSeconds}s</time>
        </div>
      </div>}
    </div>
    <footer className={`terminal-ai-composer${integratedComposer ? ' is-integrated' : ''}`}>
      {error && <div className="terminal-ai-error" role="alert">{error} <button onClick={() => setRetry(value => value + 1)}>Reload journal</button></div>}
      {!integratedComposer && (typeof controls === 'function' ? controls(busy || loading || clearing) : controls)}
      <div className="terminal-ai-command-deck">
        <form onSubmit={event => { event.preventDefault(); void send(); }}>
          {attachments.length > 0 && <div className="terminal-ai-attachments" aria-label="Attached files">
            {attachments.map((file, index) => <span key={`${file.name}-${file.lastModified}-${index}`} title={file.name}>
              <i aria-hidden="true">{isImageAttachment(file) ? 'IMG' : 'FILE'}</i><b>{file.name}</b>
              <button type="button" onClick={() => onRemoveAttachment(index)} aria-label={`Remove ${file.name}`}>×</button>
            </span>)}
          </div>}
          <div className="terminal-ai-entry-row">
            <textarea ref={composerInput} aria-label={integratedComposer ? 'Message the PINAKA orchestrator or a specialist' : 'Message Maya or a specialist agent'} placeholder={integratedComposer ? 'Ask PINAKA about your market…' : 'Ask Maya, or write an instruction and choose an agent…'} value={draft} disabled={busy} onChange={event => setDraft(event.target.value)} rows={integratedComposer ? 3 : 4} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send(); } }} />
          </div>
          <div className="terminal-ai-composer-toolbar">
            {integratedComposer && <div className="terminal-ai-bottom-controls">{typeof controls === 'function' ? controls(busy || loading || clearing) : controls}</div>}
            {actionRail(draft, () => setDraft(''), (agentId, instruction, label) => { void send(agentId, instruction, label); }, busy || loading || clearing || focusPending)}
            <div className="terminal-ai-send-tools">
              <input ref={attachmentInput} type="file" multiple hidden onChange={event => { const files = Array.from(event.target.files || []); if (files.length) onAddAttachments(files); event.target.value = ''; }} />
              <button type="button" className="terminal-ai-attach-button" disabled={busy} onClick={() => attachmentInput.current?.click()} aria-label="Attach images or files" title="Attach images or files">
                <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m21.4 11.6-8.9 8.9a6 6 0 0 1-8.5-8.5l9.6-9.6a4 4 0 1 1 5.7 5.7l-9.6 9.6a2 2 0 0 1-2.8-2.8l8.9-8.9" /></svg>
              </button>
              <button type="submit" disabled={busy || loading || clearing || !!activeAgent || focusPending || !draft.trim()} aria-label={integratedComposer ? 'Send to PINAKA orchestrator' : 'Send to Maya'}>↑</button>
            </div>
          </div>
        </form>
      </div>
      <div className="terminal-ai-composer-meta"><span>Saved with this {workspace === 'portfolio' ? 'portfolio' : 'trade'}</span><span>Enter to send · Shift + Enter for a new line</span></div>
    </footer>
  </div>;
}

function MemoryTimelineEntry({ event }: { event: MemoryEvent }) {
  const observations = Array.isArray(event.payload?.observations) ? event.payload.observations : [];
  const zones = Array.isArray(event.payload?.zones) ? event.payload.zones : [];
  const objects = Array.isArray(event.payload?.objects) ? event.payload.objects : [];
  const relationships = Array.isArray(event.payload?.relationships) ? event.payload.relationships : [];
  return <details className={`terminal-ai-entry terminal-ai-activity terminal-memory-entry is-memory is-${event.status.toLowerCase()}`}>
    <summary className="terminal-memory-summary">
      <span className="terminal-memory-summary-head">
        <strong>{event.label}</strong>
        <span>Version {event.version} · {event.status}</span>
        <time dateTime={event.created_at}>{localTime(event.created_at)}</time>
      </span>
      <span className="terminal-ai-activity-body">
        <b>{event.group.replace(/_/g, ' ')}</b>
        <span>{event.summary || 'Confirmed market state saved.'}</span>
      </span>
      <i className="terminal-memory-chevron" aria-hidden="true">›</i>
    </summary>
    <div className="terminal-memory-details">
      {event.group === 'market_map' && <section className="terminal-market-checkpoint">
        <header><strong>Saved market objects</strong><span>{objects.length}</span></header>
        {objects.map(object => <details key={object.id}>
          <summary><strong>{object.name}</strong><span>{object.type} · {object.timeframe} · {object.status}</span></summary>
          <p>{Object.values(object.properties || {}).filter(Boolean).map(String).join(' · ')}</p>
          {object.notes && <p>{object.notes}</p>}
          {relationships.filter(r => r.sourceId === object.id || r.targetId === object.id).map(r => <p key={r.id}>
            {objects.find(o => o.id === r.sourceId)?.name} <b>{r.type.replace(/_/g, ' ')}</b> {objects.find(o => o.id === r.targetId)?.name}{r.priority && ` · ${r.priority}`}{r.status === 'Failed' && ' · Failed'}
          </p>)}
          {object.interactions?.map(i => <p key={i.id}><b>{i.label}</b> · {i.chartTime.replace('T', ' ')} — {i.evidence}</p>)}
        </details>)}
        {!objects.length && <p>This revision contains no objects.</p>}
      </section>}
      {observations.length > 0 && <section>
        <header><strong>Saved observations</strong><span>{observations.length}</span></header>
        <div className="terminal-memory-observation-list">
          {observations.map((observation, index) => <article key={observation.id || `${observation.dimensionId}-${index}`}>
            <span>{String(index + 1).padStart(2, '0')}</span>
            <div>
              <strong>{observation.dimensionName || observation.dimensionId || 'Observation'}</strong>
              <small>{[observation.group, observation.timeframe].filter(Boolean).join(' · ')}</small>
            </div>
            <b>{observation.value || observation.objectRef || 'Recorded'}</b>
            {observation.note && <p>{observation.note}</p>}
          </article>)}
        </div>
      </section>}
      {zones.length > 0 && <section>
        <header><strong>Referenced zones</strong><span>{zones.length}</span></header>
        <div className="terminal-memory-zone-list">
          {zones.map((zone, index) => <article key={zone.zoneId || index}>
            <b>{zone.zoneId || `Zone ${index + 1}`}</b>
            <strong>{zone.zone?.type || zone.zone?.family || 'Registered zone'}</strong>
            <span>{[
              zone.sourceTimeframe,
              zone.role,
              zone.zone?.lowerPrice && zone.zone?.upperPrice
                ? `${zone.zone.lowerPrice}–${zone.zone.upperPrice}`
                : zone.zone?.lowerPrice || zone.zone?.upperPrice,
            ].filter(Boolean).join(' · ')}</span>
          </article>)}
        </div>
      </section>}
      {event.group !== 'market_map' && !observations.length && !zones.length && <p className="terminal-memory-no-detail">No structured detail was stored with this version.</p>}
    </div>
  </details>;
}

function StrategyTimelineEntry({ event, deleting, onDelete }: { event: StrategyActivity; deleting: boolean; onDelete: () => void }) {
  return <article className={`terminal-ai-entry terminal-ai-activity is-strategy is-${event.action.toLowerCase()}`}>
    <header>
      <strong>Strategy</strong>
      <span>{event.action.replace(/_/g, ' ')}</span>
      <time dateTime={event.created_at}>{localTime(event.created_at)}</time>
      <div className="terminal-ai-activity-actions"><button type="button" disabled={deleting} onClick={onDelete}>{deleting ? 'Deleting…' : 'Delete'}</button></div>
    </header>
    <div className="terminal-ai-activity-body">
      <b>{event.strategy_id}</b>
      <p>{event.text}</p>
      {event.variant_id && <small>{event.variant_id}{event.variant_name ? ` · ${event.variant_name}` : ''}</small>}
    </div>
  </article>;
}

function ExecutionTimelineEntry({ event, deleting, onEdit, onDelete }: { event: ExecutionEvent; deleting: boolean; onEdit: () => void; onDelete: () => void }) {
  const values = Object.entries(event.values || {}).map(([key, value]) => `${humanLabel(key)}: ${Array.isArray(value) ? value.join(', ') : value}`);
  return <article className={`terminal-ai-entry terminal-ai-activity is-execution ${event.status !== 'ACTIVE' ? 'is-muted' : ''}`}>
    <header>
      <strong>Live event</strong>
      <span>#{String(event.sequence).padStart(2, '0')} · {event.status}</span>
      <time dateTime={event.recorded_at || event.occurred_at}>{localTime(event.recorded_at || event.occurred_at)}</time>
      <div className="terminal-ai-activity-actions">
        <button type="button" disabled={deleting || event.status !== 'ACTIVE'} onClick={onEdit}>Edit</button>
        <button type="button" disabled={deleting} onClick={onDelete}>{deleting ? 'Deleting…' : 'Delete'}</button>
      </div>
    </header>
    <div className="terminal-ai-activity-body">
      <b>{String(event.component_name || '').replace(/^Component\s+\d+\s+—\s+/i, '')}</b>
      {values.length > 0 && <p>{values.join(' · ')}</p>}
      {event.note && <small>{event.note}</small>}
    </div>
  </article>;
}

function timestamp(value: string) {
  const parsed = Date.parse(value || '');
  return Number.isNaN(parsed) ? 0 : parsed;
}

function localTime(value: string) {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? '' : parsed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function ChatReply({ event }: { event: Event }) {
  const agents = Array.isArray(event.agents_invoked) ? event.agents_invoked.filter(Boolean) : [];
  const reasoning = formatReasoning(event.reasoning_steps);
  const evidence = formatEvidence(event.evidence);
  return <div className="terminal-chat-reply">
    {agents.length > 0 && <div className="terminal-ai-agent-trace" aria-label="Agents invoked">
      <small>Via</small>
      <div>{agents.map(agent => <span key={agent}>{agent}</span>)}</div>
    </div>}
    <PublicAnswer text={event.text || ''} />
    <ReplyDetails reasoning={reasoning} evidence={evidence} />
  </div>;
}

function WorkflowReply({ name, output }: { name: string; output: Record<string, unknown> }) {
  const presented: Record<string, unknown> = output.final_response ? output : prepareAIJournalOutput(name, output);
  const finalResponse = firstText(presented, ['final_response', 'response']) || 'The agent returned no final response.';
  const memoryStatus = typeof presented.memory_status === 'string' ? presented.memory_status : '';
  const agents = Array.isArray(presented.agents_invoked) ? presented.agents_invoked.filter(Boolean).map(String) : [];
  const reasoning = formatReasoning(presented.reasoning_steps);
  const evidence = formatEvidence(presented.evidence);
  return <div className="terminal-workflow-reply">
    {memoryStatus && <div className={`terminal-memory-status is-${memoryStatus.toLowerCase()}`}>{memoryStatus === 'STALE' ? 'Inputs changed · rerun recommended' : memoryStatus}</div>}
    {agents.length > 0 && <div className="terminal-ai-agent-trace" aria-label="Agents invoked">
      <small>Via</small>
      <div>{agents.map(agent => <span key={agent}>{agent}</span>)}</div>
    </div>}
    <PublicAnswer text={finalResponse} />
    <ReplyDetails reasoning={reasoning} evidence={evidence} />
  </div>;
}

function PublicAnswer({ text }: { text: string }) {
  // Presentation only: preserve the complete answer and ordinary Markdown.
  // Public plain-text section labels become readable headings; code stays intact.
  const headings: Record<string, string> = {
    SUMMARY: 'Summary', ASSESSMENT: 'Assessment', CONCLUSION: 'Conclusion',
    EXPLANATION: 'Explanation', 'SUPPORTING EVIDENCE': 'Supporting evidence',
    'CONTRADICTING EVIDENCE': 'Contradicting evidence', 'MISSING EVIDENCE': 'Missing evidence',
    INVALIDATION: 'Invalidation', 'VALIDITY HORIZON': 'Validity horizon',
  };
  let fenced = false;
  const answer = stripThinking(text).split('\n').map(line => {
    if (/^\s*(```|~~~)/.test(line)) { fenced = !fenced; return line; }
    if (fenced) return line;
    const match = line.match(/^\s*(?:\*\*)?([A-Z][A-Z _/-]+?)(?:\*\*)?\s*:\s*(?:\*\*)?\s*(.*)$/);
    if (!match) return line;
    const heading = headings[match[1].replace(/_/g, ' ').trim()];
    return heading ? `\n### ${heading}\n\n${match[2]}` : line;
  }).join('\n');
  return <div className="terminal-ai-prose"><ReactMarkdown>{answer}</ReactMarkdown></div>;
}

function ReplyDetails({ reasoning, evidence }: { reasoning: string; evidence: string }) {
  if (!reasoning && !evidence) return null;
  return <div className="terminal-reply-details" aria-label="Response sources and rationale">
    {reasoning && <details className="terminal-reply-disclosure"><summary>Reasoning</summary><div className="terminal-ai-prose"><ReactMarkdown>{reasoning}</ReactMarkdown></div></details>}
    {evidence && <details className="terminal-reply-disclosure"><summary>Evidence</summary><div className="terminal-ai-prose"><ReactMarkdown>{evidence}</ReactMarkdown></div></details>}
  </div>;
}

function NotebookRunReply({ output }: { output: Record<string, unknown> }) {
  const metrics = output.metrics && typeof output.metrics === 'object' && !Array.isArray(output.metrics) ? Object.entries(output.metrics) : [];
  const parameters = output.parameters && typeof output.parameters === 'object' ? Object.entries(output.parameters) : [];
  return <div className="portfolio-notebook-result">
    <div className="portfolio-notebook-result-meta"><span>v{String(output.strategy_version || '')}</span><span>{String(output.status || '')}</span></div>
    <div className="terminal-ai-prose"><ReactMarkdown>{String(output.final_response || '')}</ReactMarkdown></div>
    {metrics.length > 0 && <dl className="portfolio-notebook-metrics">{metrics.map(([key, value]) => <div key={key}><dt>{key.replace(/_/g, ' ')}</dt><dd>{String(value)}</dd></div>)}</dl>}
    <details className="terminal-reply-disclosure"><summary>Run details</summary><div className="portfolio-notebook-run-details"><p>Run {String(output.run_id || '')}</p>{parameters.map(([key, value]) => <p key={key}>{key.replace(/_/g, ' ')}: {String(value)}</p>)}</div></details>
  </div>;
}

function firstText(output: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = output[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

function stripThinking(value: string) {
  return value.replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/<thinking>[\s\S]*?<\/thinking>/gi, '').trim();
}

function formatReasoning(value: unknown) {
  if (!value) return '';
  if (typeof value === 'string') return stripThinking(value);
  if (Array.isArray(value)) return value.map((step, index) => {
    if (typeof step === 'string') return `${index + 1}. ${step}`;
    if (!step || typeof step !== 'object') return '';
    const item = step as Record<string, unknown>;
    const agent = String(item.agent || item.name || `Step ${index + 1}`);
    const content = String(item.content || item.text || item.summary || '');
    return content ? `**${agent}**\n\n${content}` : '';
  }).filter(Boolean).join('\n\n');
  return readableEvidence(value);
}

function formatEvidence(value: unknown) {
  return value ? readableEvidence(value) : '';
}

function readableEvidence(value: unknown, label = ''): string {
  if (value == null || value === '') return '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return label ? `- **${humanLabel(label)}:** ${String(value)}` : String(value);
  if (Array.isArray(value)) return value.map(item => {
    if (item && typeof item === 'object') {
      const record = item as Record<string, unknown>;
      const statement = firstText(record, ['statement', 'content', 'text', 'summary', 'claim']);
      return statement ? `- ${statement}` : readableEvidence(item);
    }
    return `- ${String(item)}`;
  }).filter(Boolean).join('\n');
  const hidden = new Set(['source_id', 'id', 'hash', 'content_hash', 'snapshot_hash', 'created_at', 'updated_at', 'provenance']);
  return Object.entries(value as Record<string, unknown>)
    .filter(([key]) => !hidden.has(key))
    .map(([key, item]) => {
      const content = readableEvidence(item, key);
      if (!content) return '';
      return item && typeof item === 'object' ? `**${humanLabel(key)}**\n\n${content}` : content;
    }).filter(Boolean).join('\n\n');
}

function humanLabel(value: string) {
  return value.replace(/_/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase());
}
