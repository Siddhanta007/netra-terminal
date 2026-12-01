import { useEffect, useRef, useState } from 'react';
import { useNetraUtils } from '@/hooks/useNetraUtils';
import { SectionActionPortalContext } from '@/components/UI/SectionActionButton';
import UnifiedTradeCard from './UnifiedTradeCard';
import { mkCard, tradeCardLabel } from './helpers';
import type { TradeCard } from './types';
import '@/features/terminal/components/terminal-workspace.css';

export type SavedCardPosition = { id: string; client_position_id: string; revision: number; presentation?: Partial<TradeCard>; state: { status: string } };

/** Product hosts supply persistence and strategy context; the editor stays shared. */
export default function PositionCardWorkspace({ positions, asset, username, strategy, readOnly, saveCard, onSaved, sourceSessionId, workspace = 'trishul' }: {
  positions: SavedCardPosition[]; asset: string; username: string;
  sourceSessionId?: string; workspace?: 'pinaka' | 'trishul' | 'portfolio';
  strategy?: NonNullable<TradeCard['strategy']>; readOnly: boolean;
  saveCard: (card: TradeCard) => Promise<SavedCardPosition>;
  onSaved: () => void;
}) {
  const { getAuthHeaders, showToast } = useNetraUtils();
  const fresh = (sequence: number): TradeCard => ({ ...mkCard(sequence), executionMode: 'PAPER', underlyingAsset: asset, strategy });
  const restore = (position: SavedCardPosition, sequence: number): TradeCard => ({
    ...fresh(sequence), ...position.presentation, id: position.client_position_id,
    positionId: position.id, positionRevision: position.revision,
    closed: position.state.status === 'CLOSED',
  });
  const [cards, setCards] = useState<TradeCard[]>(() => positions.length ? positions.map(restore) : [fresh(0)]);
  const [activeId, setActiveId] = useState(cards[0]?.id);
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  useEffect(() => {
    setCards(current => {
      const next = current.map(card => {
        const stored = positions.find(position => position.client_position_id === card.id);
        return stored && card.positionRevision !== stored.revision ? restore(stored, card.sequence) : card;
      });
      for (const position of positions) if (!next.some(card => card.id === position.client_position_id)) next.push(restore(position, next.length));
      return next;
    });
  }, [positions]); // A server revision replaces a saved snapshot; local draft edits stay local.
  useEffect(() => {
    setCards(current => current.map(card => !card.positionId && !card.entry && !card.notes && !card.assetSuffix && !card.addEntries.length && !card.partialExits.length ? { ...card, strategy } : card));
  }, [strategy?.strategy_id, strategy?.version]);
  const active = cards.find(card => card.id === activeId) || cards[0];
  const update = (updates: Partial<TradeCard>) => {
    if (!readOnly && active) setCards(current => current.map(card => card.id === active.id ? { ...card, ...updates } : card));
  };
  const save = async (updates: Partial<TradeCard> = {}) => {
    if (pending.current || readOnly || !active) return false;
    pending.current = true; setSaving(true);
    const snapshot = { ...active, ...updates, draftSavedAt: active.draftSavedAt || new Date().toISOString() };
    try {
      const stored = await saveCard(snapshot);
      setCards(current => current.map(card => card.id === snapshot.id ? restore(stored, card.sequence) : card));
      showToast('Position saved', 'success');
      onSaved();
      return true;
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : 'Position save failed', 'error');
      return false;
    } finally { pending.current = false; setSaving(false); }
  };
  return <aside className="terminal-trade-dock is-inline shared-position-cards" aria-label="Trading card workspace">
    <header className="terminal-trade-tabs"><div className="terminal-trade-left-rail"><div className="terminal-trade-tab-list" role="tablist" aria-label="Position cards">
      {cards.map(card => <div className="terminal-trade-tab" data-selected={active?.id === card.id || undefined} key={card.id}>
        <button type="button" role="tab" aria-selected={active?.id === card.id} disabled={saving} onClick={() => setActiveId(card.id)}><span>{tradeCardLabel(card)}</span><i className={card.positionId ? 'is-saved' : ''} aria-hidden="true" /></button>
        {!card.positionId && !readOnly && <button type="button" className="terminal-trade-tab-close" disabled={saving} aria-label={`Remove draft ${tradeCardLabel(card)}`} onClick={() => setCards(current => current.filter(item => item.id !== card.id))}>×</button>}
      </div>)}
      <button type="button" className="terminal-trade-tab-add" disabled={readOnly || saving || !strategy} aria-label="Add position card" onClick={() => { const next = fresh(cards.reduce((highest, card) => Math.max(highest, card.sequence), -1) + 1); setCards(current => [...current, next]); setActiveId(next.id); }}>+</button>
    </div></div></header>
    {active && <><div className="shared-position-strategy"><span>{active.strategy?.name || 'Choose a strategy package'}</span><small>v{active.strategy?.version || '—'} · Paper record</small></div><div className="terminal-trade-dock-body"><div className="terminal-selected-trade" role="tabpanel">
      <SectionActionPortalContext.Provider value={null}><UnifiedTradeCard key={active.id} card={active} tradeIndex={cards.indexOf(active)} assetPrefix={asset}
        username={username} terminalSessionId={sourceSessionId || null} workspace={workspace} executionModes={['PAPER']} assetReadOnly
        onChange={update} onSaveDraft={save}
        onRemove={() => setCards(current => current.filter(card => card.id !== active.id))} canRemove={!active.positionId}
        isLocked={readOnly || saving || !active.strategy} getAuthHeaders={getAuthHeaders} /></SectionActionPortalContext.Provider>
    </div></div></>}
  </aside>;
}
