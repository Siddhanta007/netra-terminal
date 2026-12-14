import { useMarketMap } from '@/features/pinaka/market/MarketMapContext';
import { SectionNavigationContext } from '@/components/UI/SectionActionButton';
import { Children, cloneElement, isValidElement, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ActionSpinner } from '@/components/UI/LoadingSpinners';
import { useNetra } from '@/context/NetraContext';
import TerminalAI from './TerminalAI';
import TerminalAIControls from './TerminalAIControls';
import TerminalAgentStack, { type TerminalAgent } from './TerminalAgentStack';
import { isImageAttachment } from './attachmentContext';
import { API_BASE } from '@/utils/constants';
import { useNetraUtils } from '@/hooks/useNetraUtils';

interface Props {
  canvasOnly?: boolean;
  canvasWidth?: number;
  mayaVisible?: boolean;
  onCanvasWidthChange?: (width: number) => void;
  children: ReactNode;
  analysis: ReactNode;
  aiTools: ReactNode;
  tradeDock?: ReactNode;
  mayaControlsHost?: HTMLElement | null;
  contextReady: boolean;
  regimeReady: boolean;
  environmentReady: boolean;
  alphaReady: boolean;
}

export default function TerminalWorkspace({ children, analysis, aiTools, tradeDock, mayaControlsHost, canvasOnly=false, canvasWidth, mayaVisible=true, onCanvasWidthChange, contextReady, regimeReady, environmentReady, alphaReady }: Props) {
  const ctx = useNetra();
  const { graph, saved, dirty, mayaFocus, setMayaFocus } = useMarketMap();
  const { getAuthHeaders } = useNetraUtils();
  const [error, setError] = useState('');
  const [mobilePane, setMobilePane] = useState('operator');
  useEffect(()=>setMobilePane(mayaVisible?'ai':'operator'),[mayaVisible]);
  useEffect(() => {
    if (mayaFocus?.kind === 'setup') setMobilePane('ai');
  }, [mayaFocus]);
  const [localSplit, setLocalSplit] = useState(70);
  const split = canvasWidth ?? localSplit;
  const resizePanels = (width: number) => {
    const next = Math.min(80, Math.max(35, width));
    if (onCanvasWidthChange) onCanvasWidthChange(next);
    else setLocalSplit(next);
  };
  const root = useRef<HTMLDivElement>(null);
  const [operatorTab, setOperatorTab] = useState(0);
  const [directAgents, setDirectAgents] = useState<TerminalAgent[]>([]);
  const [agentRetry, setAgentRetry] = useState(0);
  const operatorSections = isValidElement<{ children: ReactNode }>(children)
    ? Children.toArray(children.props.children).filter(child => isValidElement(child) && child.type !== 'footer')
    : [children];
  const sectionLabel = (child: ReactNode, index: number) => {
    if (!isValidElement<{ title?: string }>(child)) return `Phase ${index}`;
    const title = child.props.title || '';
    if (/pre-session/i.test(title)) return 'Pre-session';
    if (/regime/i.test(title)) return 'Regime';
    if (/context|structure|macro/i.test(title)) return 'Context';
    if (/environment|pulse/i.test(title)) return 'Environment';
    if (/command/i.test(title)) return 'Command';
    if (/trad|mission/i.test(title)) return 'Trades';
    return title || `Phase ${index}`;
  };
  const sectionTab = (child: ReactNode, index: number) => {
    const label = sectionLabel(child, index);
    return label === 'Context' ? 0 : label === 'Regime' ? 1 : label === 'Environment' ? 2 : 3;
  };
  const scrollToOperatorSection = (tab: number) => {
    const index = operatorSections.findIndex((child, childIndex) => sectionTab(child, childIndex) === tab);
    if (index < 0) return;
    setOperatorTab(tab);
    const scroller = root.current?.querySelector('.workspace-operator-scroll');
    const section = root.current?.querySelector(`[data-operator-section="${index}"]`);
    if (scroller instanceof HTMLElement && section instanceof HTMLElement) {
      scroller.scrollTo({ top: Math.max(0, section.offsetTop - 8), behavior: 'smooth' });
    }
  };
  const advanceSection = (index: number) => {
    const next = Math.min(index + 1, operatorSections.length - 1);
    scrollToOperatorSection(sectionTab(operatorSections[next], next));
  };
  const systemBusy = ctx.isGeneratingH1 || ctx.isGeneratingRegime || ctx.isEvaluating || ctx.isPredictingWeapon || ctx.isAuditing;
  const busy = systemBusy;
  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_BASE}/api/maya/agents?workspace=pinaka`, { headers: getAuthHeaders(), signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error(`Agent catalogue HTTP ${response.status}`);
        return response.json();
      })
      .then((payload: { agents?: TerminalAgent[] }) => {
        if (controller.signal.aborted) return;
        setError('');
        const agents = Array.isArray(payload.agents) ? payload.agents : [];
        setDirectAgents(agents
          .filter(agent => agent.direct_invocation && (agent.workspace === 'pinaka' || agent.allowed_workspaces?.includes('pinaka')))
          .sort((left, right) => (left.workflow_order ?? 100) - (right.workflow_order ?? 100)));
      })
      .catch(cause => {
        if (cause instanceof DOMException && cause.name === 'AbortError') return;
        setError('Maya agent catalogue is unavailable.');
      });
    return () => controller.abort();
  }, [getAuthHeaders, agentRetry]);
  const activeAgent = (ctx.isUploadingImage ? 'Visual' : null)
    || (ctx.isGeneratingH1 ? 'Structure' : null)
    || (ctx.isGeneratingRegime ? 'Regime' : null)
    || (ctx.isEvaluating ? 'Environment' : null)
    || (ctx.isPredictingWeapon ? 'Strategy' : null)
    || (ctx.isAuditing ? 'Review' : null);
  const composerControls = (composerBusy: boolean) => <TerminalAIControls busy={busy || composerBusy} compact />;
  const composerActionRail = (_draft: string, _clear: () => void, invoke?: (agentId: string, instruction: string, label: string) => void, composerBusy?: boolean) =>
    <TerminalAgentStack agents={directAgents} disabled={busy || !!composerBusy} error={error} onRetry={() => setAgentRetry(value => value + 1)}
      onInvoke={agent => invoke?.(agent?.id || '', agent?.default_instruction || (agent ? `Use your ${agent.name} expertise to assess the saved market evidence.` : 'Review the saved market map and identify what deserves attention.'), agent?.name || 'PINAKA')} />;
  const focusIds = mayaFocus?.kind === 'setup' ? [mayaFocus.id] : mayaFocus?.ids ?? [];
  const focusPending = focusIds.some(id => !saved.objects.some(object => object.id === id));
  const focusNames = focusIds.map(id => graph.objects.find(object => object.id === id)?.name || id);
  const header = mayaVisible && mayaFocus && <div className="pinaka-maya-selection">
    <span role="status" title={focusNames.join(', ')}>
      {mayaFocus.kind === 'setup' ? `Setup path · ${focusNames[0]}` : `${focusIds.length} canvas ${focusIds.length === 1 ? 'card' : 'cards'} selected`}
    </span>
    {focusPending ? <small>Save Market to send</small> : dirty && <small>Using saved revision {saved.revision}</small>}
    <button type="button" aria-label="Clear Maya selection" onClick={() => setMayaFocus(null)}>×</button>
  </div>;
  const mergedTradeDock = isValidElement<{ leadingControls?: ReactNode; statusContent?: ReactNode }>(tradeDock)
    ? cloneElement(tradeDock, {
      statusContent: <><span>Saved with this trade</span><span>Enter to send · Shift + Enter for a new line</span></>,
    })
    : tradeDock;
  return <div ref={root} className={`terminal-workspace${canvasOnly?' is-canvas-only':''}${mayaVisible?'':' is-maya-hidden'}`} style={{ '--operator-width': `${mayaVisible?split:100}%` } as React.CSSProperties}>
    <nav className="workspace-mobile-tabs" aria-label="Terminal workspace">
      {['operator', 'ai'].map(pane => <button key={pane} aria-pressed={mobilePane === pane} onClick={() => setMobilePane(pane)}>{pane === 'operator' ? 'Operator' : 'AI workspace'}</button>)}
    </nav>
    <div className="terminal-workspace-main">
    <section className={`workspace-operator ${mobilePane === 'operator' ? 'is-mobile-active' : ''}`} aria-label="Operator observations">
      <div className="workspace-operator-scroll" onScroll={event => {
        const scroller = event.currentTarget;
        const threshold = scroller.getBoundingClientRect().top + 32;
        let current = 0;
        scroller.querySelectorAll<HTMLElement>('[data-operator-section]').forEach(section => {
          if (section.getBoundingClientRect().top <= threshold) current = Number(section.dataset.operatorSection || 0);
        });
        const tab = sectionTab(operatorSections[current], current);
        setOperatorTab(previous => previous === tab ? previous : tab);
      }}>
        {operatorSections.map((child, index) => {
          const active = sectionTab(child, index) === operatorTab;
          return <div key={index} data-operator-section={index} className={`workspace-observation-section ${active ? 'is-active' : ''} ${sectionTab(child, index) === 3 ? 'execution-section' : ''}`}>
            <SectionNavigationContext.Provider value={() => advanceSection(index)}>
              {child}
            </SectionNavigationContext.Provider>
          </div>;
        })}
      </div>
    </section>
    <div className="workspace-divider" role="separator" aria-label="Resize operator and AI panels" aria-orientation="vertical" aria-valuemin={35} aria-valuemax={80} aria-valuenow={split} aria-valuetext={`${Math.round(split)}% canvas, ${Math.round(100 - split)}% Maya`} tabIndex={0}
      onKeyDown={event => { if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); resizePanels(split + (event.key === 'ArrowLeft' ? -2 : 2)); } }}
      onPointerDown={event => event.currentTarget.setPointerCapture(event.pointerId)}
      onPointerMove={event => { if (!event.currentTarget.hasPointerCapture(event.pointerId)) return; const rect = root.current?.getBoundingClientRect(); if (rect) resizePanels((event.clientX - rect.left) / rect.width * 100); }} />
    <section id="pinaka-maya-panel" className={`workspace-ai ${mobilePane === 'ai' ? 'is-mobile-active' : ''}`} hidden={!mayaVisible} aria-label="Trade analysis and conversation">
      {ctx.activeSessionId && <TerminalAI key={ctx.activeSessionId} sessionId={ctx.activeSessionId}
        header={header} summaryBar={null} controls={composerControls} actionRail={composerActionRail} integratedComposer
        canvasHeader={mayaControlsHost?({clear,clearing,canClear})=>createPortal(
          <button type="button" className="pk-header-icon" aria-label="Clear Maya canvas" title="Clear Maya chat history" disabled={!canClear||busy} aria-busy={clearing} onClick={clear}>
            {clearing?<ActionSpinner micro showLabel={false} label="Clearing Maya"/>:<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/></svg>}
          </button>,mayaControlsHost):undefined}
        emptyState={compose => (
          <section className="pinaka-maya-welcome">
            <span className="pinaka-maya-welcome-mark" aria-hidden="true">✦</span>
            <h2>What are you seeing in the market?</h2>
            <p>Ask Maya to examine the evidence in your market map.</p>
            <button type="button" onClick={() => compose('Review the saved market map. What supports the current thesis, and what would challenge it?')}>
              Review the market map <span aria-hidden="true">↗</span>
            </button>
          </section>
        )}
        cardFocus={mayaFocus?.kind === 'cards' ? { object_ids: mayaFocus.ids, market_revision: saved.revision } : undefined}
        setupFocus={mayaFocus?.kind === 'setup' ? { setup_id: mayaFocus.id, market_revision: saved.revision } : undefined}
        focusPending={focusPending}
        activeAgent={activeAgent}
        attachments={ctx.uploadedVisionFiles} visualContext={ctx.imageDescription}
        onAddAttachments={files => {
          if (files.some(isImageAttachment)) ctx.setImageDescription(null);
          ctx.setUploadedVisionFiles([...ctx.uploadedVisionFiles, ...files]);
        }}
        onRemoveAttachment={index => ctx.setUploadedVisionFiles(ctx.uploadedVisionFiles.filter((_, itemIndex) => itemIndex !== index))}
        />}

    </section>
    </div>
    {mergedTradeDock}
  </div>;
}
