import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface TerminalAgent {
  id: string;
  name: string;
  description: string;
  workspace: string;
  allowed_workspaces?: string[];
  workflow_order?: number;
  direct_invocation: boolean;
  display_label: string;
  default_instruction: string;
}

/** Direct actions share the composer's draft, attachments, pending turn and retry. */
export default function TerminalAgentStack({ agents, disabled, error, onRetry, onInvoke }: {
  agents: TerminalAgent[]; disabled: boolean; error: string;
  onRetry: () => void; onInvoke: (agent?: TerminalAgent) => void;
}) {
  const [open, setOpen] = useState(false);
  const [placement, setPlacement] = useState({ left: 0, bottom: 0, width: 320, maxHeight: 320 });
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const rect = trigger.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(344, window.innerWidth - 24);
      setPlacement({ left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)),
        bottom: window.innerHeight - rect.top + 8, width, maxHeight: Math.max(80, Math.min(400, rect.top - 20)) });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
    const outside = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node) && !trigger.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); setOpen(false); trigger.current?.focus(); }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);
  useEffect(() => { if (disabled) setOpen(false); }, [disabled]);
  const invoke = (agent?: TerminalAgent) => { setOpen(false); onInvoke(agent); };
  return <>
    <button ref={trigger} className="terminal-agent-stack-trigger" type="button" disabled={disabled}
      aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined}
      onClick={() => setOpen(value => !value)} onKeyDown={event => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); setOpen(true); }
      }}>
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/></svg>
      Agents <span aria-hidden="true">⌃</span>
    </button>
    {open && createPortal(<div ref={menu} id={id} className="terminal-agent-stack-menu" role="menu" aria-label="PINAKA agents" style={placement}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node) && event.relatedTarget !== trigger.current) setOpen(false); }}
      onKeyDown={event => {
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
        const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (current + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
        buttons[next]?.focus();
      }}>
      <button type="button" role="menuitem" className="terminal-agent-orchestrator" onClick={() => invoke()}><span><strong>PINAKA orchestrator</strong><small>Let PINAKA choose the expertise for your message</small></span><span aria-hidden="true">↗</span></button>
      <div className="terminal-agent-stack-label">Invoke a specialist</div>
      {agents.map(agent => <button key={agent.id} type="button" role="menuitem" onClick={() => invoke(agent)} title={agent.description}>
        <span><strong>{agent.name}</strong><small>{agent.description}</small></span><span aria-hidden="true">↗</span>
      </button>)}
      {error ? <div className="terminal-agent-stack-feedback" role="alert">{error}<button role="menuitem" type="button" onClick={onRetry}>Reload agents</button></div>
        : !agents.length && <div className="terminal-agent-stack-feedback">Loading specialists…</div>}
    </div>, document.body)}
  </>;
}
