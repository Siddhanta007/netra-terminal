import { useEffect, useMemo, useState } from 'react';
import TerminalAI from '../terminal/components/TerminalAI';
import TerminalAIControls from '../terminal/components/TerminalAIControls';
import { useNetraUtils } from '@/hooks/useNetraUtils';
import { API_BASE } from '@/utils/constants';
import type { InstrumentWorkspace } from './types';

type Agent = { id: string; workspace: string; allowed_workspaces?: string[]; display_label: string; description: string; default_instruction: string; workflow_order: number; direct_invocation: boolean };

export default function TrishulMaya({ workspace, packageId }: { workspace: InstrumentWorkspace; packageId?: string }) {
  const { getAuthHeaders } = useNetraUtils();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [attachments, setAttachments] = useState<File[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    setError('');
    fetch(`${API_BASE}/api/maya/agents?workspace=trishul`, { headers: getAuthHeaders(), signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error('Unable to load Trishul agents');
      const body = await response.json();
      setAgents((body.agents || []).filter((agent: Agent) => (agent.workspace === 'trishul' || agent.allowed_workspaces?.includes('trishul')) && agent.direct_invocation).sort((a: Agent, b: Agent) => a.workflow_order - b.workflow_order));
    }).catch(cause => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [getAuthHeaders, retry]);
  const activity = useMemo(() => workspace.positions.flatMap(position => position.executions.map(execution => ({
    id: `${position.id}:${execution.client_execution_id}`, kind: 'activity' as const, role: 'system',
    name: execution.effect === 'ENTRY' ? 'Paper entry recorded' : 'Paper exit recorded',
    text: `${position.direction} · ${execution.quantity} units at ${execution.price}\n\n${position.strategy?.name || 'Manual'} · ${position.execution_mode}`,
    created_at: execution.executed_at,
  }))), [workspace.positions]);
  const packageVersion = workspace.packages.find(item => item.id === packageId)?.version;
  return <div className="tri-maya">
    <TerminalAI key={workspace.instrument.id} sessionId={workspace.instrument.id} workspace="trishul" packageId={packageId} packageVersion={packageVersion}
      header={null} summaryBar={null} attachments={attachments} activityEvents={activity} visualContext={null}
      canvasHeader={({ clear, canClear, clearing }) => <header className="tri-maya-header"><strong>MAYA</strong><span>{workspace.instrument.name}</span><button type="button" disabled={!canClear} onClick={clear}>{clearing ? 'Clearing…' : 'Clear chat'}</button></header>}
      emptyState={compose => <section className="tri-maya-start"><span>Instrument research</span><h2>Read the evidence.<br />Understand the decision.</h2><p>Discuss this instrument, inspect a strategy package, or review your recorded positions.</p><div>{[
        ['Review this pipeline', 'Review the selected strategy pipeline. What data and model outputs are still missing?'],
        ['Inspect the risk', 'Review the available position and risk evidence. What requires attention?'],
      ].map(([label, prompt]) => <button key={label} type="button" onClick={() => compose(prompt)}>{label} ↗</button>)}</div></section>}
      controls={busy => <>{error && <p role="alert" className="terminal-ai-error">{error} <button onClick={() => setRetry(value => value + 1)}>Retry agents</button></p>}<TerminalAIControls busy={busy} /></>}
      actionRail={(_draft, _clear, invoke, busy) => <div className="terminal-ai-action-rail">{agents.map(agent => <button type="button" key={agent.id} className={`terminal-rail-action phase-theme-${agent.workflow_order}`} title={agent.description} disabled={busy} onClick={() => invoke?.(agent.id, agent.default_instruction, agent.display_label)}>{agent.display_label}</button>)}</div>}
      onAddAttachments={files => setAttachments(current => [...current, ...files])}
      onRemoveAttachment={index => setAttachments(current => current.filter((_, item) => item !== index))}
    />
  </div>;
}
