import { useEffect, useState } from 'react';
import TerminalAI from '../terminal/components/TerminalAI';
import TerminalAIControls from '../terminal/components/TerminalAIControls';
import { useNetraUtils } from '@/hooks/useNetraUtils';
import { API_BASE } from '@/utils/constants';

type Agent = {
  id: string;
  workspace: string; allowed_workspaces?: string[];
  name: string;
  display_label: string;
  description: string;
  default_instruction: string;
  direct_invocation: boolean;
  workflow_order: number;
};

export default function PortfolioMaya({ portfolioId, portfolioName, holdingId, holdingName, onPortfolioScope }: {
  portfolioId: string;
  portfolioName: string;
  holdingId?: string;
  holdingName?: string;
  onPortfolioScope: () => void;
}) {
  const { getAuthHeaders } = useNetraUtils();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [attachments, setAttachments] = useState<File[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    setError('');
    fetch(`${API_BASE}/api/maya/agents?workspace=portfolio`, { headers: getAuthHeaders(), signal: controller.signal })
      .then(async response => { if (!response.ok) throw new Error('Portfolio agents could not load.'); return response.json(); })
      .then(payload => {
        const available = (payload.agents || []).filter((agent: Agent) => (agent.workspace === 'portfolio' || agent.allowed_workspaces?.includes('portfolio')) && agent.direct_invocation).sort((a: Agent, b: Agent) => a.workflow_order - b.workflow_order);
        if (!available.length) throw new Error('Portfolio agents are unavailable.');
        setAgents(available);
      })
      .catch(cause => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [getAuthHeaders, retry]);

  return <div className="portfolio-integrated-maya">
    <TerminalAI key={portfolioId} sessionId={portfolioId} workspace="portfolio" holdingId={holdingId}
      header={null}
      summaryBar={null}
      canvasHeader={({ clear, clearing, canClear }) => <header className="portfolio-maya-header">
        <span className="portfolio-maya-wordmark">MAYA</span>
        <div className="portfolio-maya-context"><span>{holdingId ? 'Stock research' : 'Portfolio'}</span><strong title={holdingName || portfolioName}>{holdingName || portfolioName}</strong></div>
        {holdingId && <button type="button" className="portfolio-maya-reset-scope" onClick={onPortfolioScope}>Whole portfolio</button>}
        <button type="button" className="portfolio-maya-clear" disabled={!canClear} onClick={clear} aria-label={clearing ? 'Clearing conversation' : 'Clear Maya history'} title="Clear Maya history"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18M9 6V4h6v2M5 6l1 14h12l1-14M10 10v6M14 10v6" /></svg></button>
      </header>}
      emptyState={compose => <section className="portfolio-maya-start">
        <div className="portfolio-maya-start-mark" aria-hidden="true"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19V5M4 19h16M8 15l4-5 4 2 4-7" /><path d="M16 5h4v4" /></svg></div>
        <span className="portfolio-maya-eyebrow">Research · Exposure · Decisions</span>
        <h2>{holdingId ? `A closer look at ${holdingName || 'this holding'}.` : 'What needs attention?'}</h2>
        <p>A focused view of your holdings, risk, and market developments.</p>
        <div className="portfolio-maya-starters">
          {[
            { title: holdingId ? 'Review this holding' : 'Review my portfolio', detail: 'Assess the position and what deserves attention.', prompt: holdingId ? 'Review this holding in the context of my saved portfolio. What deserves attention, and what evidence is missing?' : 'Review my saved portfolio. Summarise its allocation, concentration and cash position, and prioritise what deserves attention.' },
            { title: 'Find concentration risks', detail: 'Look across positions, sectors, and cash.', prompt: 'Identify concentration and exposure risks in my saved portfolio. Separate measurable risks from those requiring additional data.' },
            { title: 'Explore market developments', detail: 'Check relevant news and its portfolio implications.', prompt: holdingId ? 'Find recent news about this company, cite the sources and dates, and explain any implications for my portfolio.' : 'Find recent news relevant to my portfolio holdings. Cite sources and publication dates, and separate facts from possible portfolio implications.' },
          ].map(item => <button key={item.title} type="button" onClick={() => compose(item.prompt)}><span><strong>{item.title}</strong><small>{item.detail}</small></span><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10" /></svg></button>)}
        </div>
        <small className="portfolio-maya-source-note">Grounded in your saved portfolio and available evidence.</small>
      </section>}
      controls={busy => <>{error && <p className="terminal-ai-error" role="alert">{error} <button type="button" onClick={() => setRetry(value => value + 1)}>Retry agents</button></p>}<TerminalAIControls busy={busy} /></>}
      actionRail={(_draft, _clear, invoke, busy) => <div className="terminal-ai-action-rail" aria-label="Portfolio Maya agents">{agents.map(agent => <button key={agent.id} type="button" className={`terminal-rail-action phase-theme-${agent.workflow_order}`} disabled={busy} title={agent.description} aria-label={`Run ${agent.name}`} onClick={() => invoke?.(agent.id, agent.default_instruction, agent.display_label)}><span>{agent.display_label}</span></button>)}</div>}
      attachments={attachments} visualContext={null}
      onAddAttachments={files => setAttachments(current => [...current, ...files])}
      onRemoveAttachment={index => setAttachments(current => current.filter((_, itemIndex) => itemIndex !== index))}
    />
  </div>;
}
