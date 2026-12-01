// Shared trade dock. Strategy families may embed it without owning it.
// Each trade uses UnifiedTradeCard for entry-model guidance plus execution
// capture. Cards persist to localStorage and mirror to the backend terminal-trade
// record.
//
// This file is the thin orchestrator for the model-neutral trade aggregate.

import { useState, useEffect, type CSSProperties, type ReactNode } from 'react';
import { useNetra } from '@/context/NetraContext';
import { activeTradeStorageKey, localDateStr, tradeCardLabel } from './helpers';
import UnifiedTradeCard from './UnifiedTradeCard';
import { useTradeCards } from './useTradeCards';
import { TerminalEmptyState, TerminalStatusBadge } from '@/components/UI/TerminalPrimitives';

export default function TradeDock({ leadingControls, statusContent, inline = false, sectionTitle = '04 — Trading Card', tabLabel, setupOptions, marketRevision }: { leadingControls?: ReactNode; statusContent?: ReactNode; inline?: boolean; sectionTitle?: string; tabLabel?: string; setupOptions?: Array<{id: string; label: string; strategy: {strategy_id: string; version: string; name?: string}}>; marketRevision?: number }) {
  const {dailyLossHit,dailyTargetHit,session,activeSessionId}=useNetra();
  const {cards,setCards,updateCard:updCard,addCard,saveDraft:saveTradeDraft,assetPrefix,getAuthHeaders}=useTradeCards();
  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [dockHeight, setDockHeight] = useState(() => {
    const saved = Number(localStorage.getItem('netra-trade-dock-height'));
    return Number.isFinite(saved) && saved >= 240 ? saved : Math.round(window.innerHeight * 0.38);
  });

  useEffect(() => {
    localStorage.setItem('netra-trade-dock-height', String(dockHeight));
  }, [dockHeight]);

  const visibleCards = cards.filter(c => c.date === localDateStr() || Boolean(c.positionId));

  useEffect(() => {
    if (!visibleCards.length) {
      setActiveCardId(null);
      return;
    }
    if (!activeCardId || !visibleCards.some(card => card.id === activeCardId)) setActiveCardId(visibleCards[0].id);
  }, [activeCardId, visibleCards]);

  const activeCard = visibleCards.find(card => card.id === activeCardId) || visibleCards[0];
  useEffect(() => {
    const key = activeTradeStorageKey(activeSessionId);
    if (activeCard?.dbId && activeCard.committedAt) localStorage.setItem(key, activeCard.dbId);
    else localStorage.removeItem(key);
  }, [activeCard?.dbId, activeCard?.committedAt, activeSessionId]);
  const addTradeTab = () => {
    const next = addCard();
    setActiveCardId(next.id);
    if (!inline) setExpanded(true);
  };
  const closeTradeTab = (cardId: string) => {
    const index = visibleCards.findIndex(card => card.id === cardId);
    const remaining = visibleCards.filter(card => card.id !== cardId);
    setCards(prev => prev.filter(card => card.id !== cardId));
    if (activeCardId === cardId) {
      const next = remaining[Math.min(index, remaining.length - 1)];
      setActiveCardId(next?.id || null);
      if (!next && !inline) setExpanded(false);
    }
  };

  const s400Active = dailyLossHit || dailyTargetHit;
  const resizeDock = (next: number) => setDockHeight(Math.min(Math.round(window.innerHeight * 0.72), Math.max(240, next)));

  return (
    <aside className={`terminal-trade-dock ${inline ? 'is-inline' : expanded ? 'is-expanded' : ''} ${tabLabel ? 'has-tab-label' : ''}`} aria-label="Trade workspace" style={{ '--trade-dock-height': `${dockHeight}px` } as CSSProperties}>
      {inline && !tabLabel && <header className="terminal-trade-section-head">
        <div>
          <strong>{sectionTitle}</strong>
          <span>Plan and manage the active trade.</span>
        </div>
      </header>}
      {!inline && <div className="terminal-trade-resize-handle" role="separator" aria-label="Resize trade workspace" aria-orientation="horizontal" tabIndex={expanded ? 0 : -1}
        onKeyDown={event => { if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); resizeDock(dockHeight + (event.key === 'ArrowUp' ? 40 : -40)); } }}
        onPointerDown={event => event.currentTarget.setPointerCapture(event.pointerId)}
        onPointerMove={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) resizeDock(window.innerHeight - event.clientY); }} />}
      <header className="terminal-trade-tabs">
        <div className="terminal-trade-left-rail">
          {tabLabel && <strong className="terminal-trade-tabs-label">{tabLabel}</strong>}
          <div className="terminal-trade-tab-list" role="tablist" aria-label="Trades">
            {visibleCards.map((card, index) => <div key={card.id} className="terminal-trade-tab" data-selected={card.id === activeCard?.id || undefined}>
              <button type="button" role="tab" aria-selected={card.id === activeCard?.id} onClick={() => { setActiveCardId(card.id); if (!inline) setExpanded(true); }}>
                <span>{tabLabel ? `Trade ${index + 1}` : tradeCardLabel(card)}</span><i aria-hidden="true" className={card.dbId ? 'is-saved' : ''} />
              </button>
              <button type="button" className="terminal-trade-tab-close" onClick={() => closeTradeTab(card.id)} aria-label={`Close Trade ${index + 1}`} title="Close trade tab">×</button>
            </div>)}
            <button type="button" className="terminal-trade-tab-add" onClick={addTradeTab} aria-label="Add trade" title="Add trade">+</button>
          </div>
          {leadingControls}
        </div>
        {statusContent && <div className="terminal-trade-status">{statusContent}</div>}
        {!inline && <div className="terminal-trade-size-controls" aria-label="Trade workspace size">
          <button type="button" onClick={() => { setExpanded(true); resizeDock(dockHeight - 60); }} aria-label="Decrease trade workspace height">↓</button>
          <button type="button" onClick={() => { setExpanded(true); resizeDock(dockHeight + 60); }} aria-label="Increase trade workspace height">↑</button>
        </div>}
        {!inline && <button type="button" className="terminal-trade-toggle" onClick={() => setExpanded(value => !value)} aria-expanded={expanded}>
          <span>{activeCard ? `${visibleCards.length} ${visibleCards.length === 1 ? 'trade' : 'trades'}` : 'Trades'}</span>
          <b aria-hidden="true">{expanded ? '↓' : '↑'}</b>
        </button>}
      </header>

      {(inline || expanded) && <div className="terminal-trade-dock-body">

      {/* S-400 KILL SWITCH — daily loss/target limit terminates the session */}
      {s400Active && (
        <div className="terminal-notice is-danger">
          <TerminalStatusBadge tone="danger">SESSION TERMINATED</TerminalStatusBadge>
          <div className="terminal-notice-description">
            {dailyLossHit ? 'Daily loss limit hit. No further trades.' : 'Daily target achieved. Session ends voluntarily.'}
          </div>
        </div>
      )}

      {/* Only the selected trade is mounted; the tabs preserve access to every draft. */}
      {activeCard ? (
        <div className="terminal-selected-trade" role="tabpanel">
            {setupOptions && <div className="position-setup-link">
              <label>Setup<select aria-label="Position setup" value={activeCard.setupId || ''} disabled={!!activeCard.positionId} onChange={event => {
                const setup = setupOptions.find(option => option.id === event.target.value);
                updCard(activeCard.id, {setupId: setup?.id, strategy: setup?.strategy});
              }}><option value="">Independent position</option>{setupOptions.map(setup => <option key={setup.id} value={setup.id}>{setup.label}</option>)}</select></label>
              <span>{activeCard.positionId ? 'Entry context is preserved with this position.' : marketRevision ? `Uses saved Market Map revision ${marketRevision} when first saved.` : 'No Market Map has been saved yet.'}</span>
            </div>}
            <UnifiedTradeCard
              key={activeCard.id}
              executionOnly={inline}
              card={activeCard}
              tradeIndex={visibleCards.findIndex(card => card.id === activeCard.id)}
              assetPrefix={assetPrefix}
              username={session?.userName || ''}
              terminalSessionId={activeSessionId ? String(activeSessionId) : null}
              onChange={updates => updCard(activeCard.id, updates)}
              onSaveDraft={updates => saveTradeDraft(activeCard.id, updates)}
              onRemove={() => setCards(prev => prev.filter(c => c.id !== activeCard.id))}
              canRemove={visibleCards.length > 1}
              isLocked={false}
              getAuthHeaders={getAuthHeaders}
            />
        </div>
      ) : (
        <TerminalEmptyState title="No active trades" description="Use + to add a trade. Closed trades are recorded below." />
      )}
      </div>}
    </aside>
  );
}
