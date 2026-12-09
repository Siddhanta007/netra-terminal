import { useEffect, useMemo, useRef, useState } from 'react';
import { useNetra } from '@/context/NetraContext';
import { useNetraUtils } from '@/hooks/useNetraUtils';
import { API_BASE } from '@/utils/constants';
import type { TradeCard } from './types';
import { TERMINAL_STATS_EVENT, tradeCardsStorageKey, computeTerminalSessionStats, mkCard } from './helpers';
import { saveTerminalPosition } from './positionService';

/** Shared card storage and ledger lifecycle, independent of its dock or canvas presentation. */
export function useTradeCards({initialCard=true, retainedIds=[]}: {initialCard?:boolean;retainedIds?:string[]}={}) {
  const {session,activeSessionId,saveSession,showToast}=useNetra();
  const assetPrefix=(session?.assetName||'').trim();
  const {getAuthHeaders}=useNetraUtils();
  const cardsStorageKey=useMemo(()=>tradeCardsStorageKey(activeSessionId),[activeSessionId]);
  const retainedIdsRef=useRef(retainedIds);retainedIdsRef.current=retainedIds;
  const loadCards = (key: string): TradeCard[] => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as TradeCard[];
        if (Array.isArray(parsed)) return parsed.map((card, index) => ({
          ...card,
          sequence: Number.isInteger(card.sequence) ? card.sequence : index,
          draftSavedAt: card.draftSavedAt || null,
          committedAt: card.committedAt || null,
        }));
      }
    } catch { /* ignore */ }
    return initialCard ? [mkCard()] : [];
  };

  const [cards, setCards] = useState<TradeCard[]>(() => loadCards(cardsStorageKey));

  const cardsRef=useRef(cards);cardsRef.current=cards;
  useEffect(() => {
    setCards(loadCards(cardsStorageKey));
  }, [cardsStorageKey]);

  useEffect(() => {
    if (!activeSessionId) return;
    const controller = new AbortController();
    void fetch(`${API_BASE}/api/ledger/positions?source_session_id=${encodeURIComponent(String(activeSessionId))}`, {
      headers: getAuthHeaders(), signal: controller.signal,
    }).then(async response => {
      if (!response.ok) return;
      const positions: Array<{ id: string; client_position_id: string; revision: number; presentation?: Partial<TradeCard>; state: { status: string } }> = await response.json();
      if (controller.signal.aborted) return;
      setCards(current => {
        const localCards = positions.some(position => position.presentation)
          ? current.filter(card => !initialCard || retainedIdsRef.current.includes(card.id) || card.positionId || card.dbId || card.draftSavedAt || card.entry || card.notes || card.assetSuffix || card.addEntries.length || card.partialExits.length)
          : current;
        const restored = localCards.map(card => {
          const position = positions.find(item => item.client_position_id === card.id);
          if (!position) return card;
          const saved = card.positionRevision !== position.revision ? position.presentation : {};
          return { ...card, ...saved, closed: position.state.status === 'CLOSED', positionId: position.id, positionRevision: position.revision };
        });
        for (const position of positions) {
          if (position.state.status === 'CANCELLED' || !position.presentation || restored.some(card => card.id === position.client_position_id)) continue;
          restored.push({ ...mkCard(), ...position.presentation, closed: position.state.status === 'CLOSED', id: position.client_position_id, positionId: position.id, positionRevision: position.revision });
        }
        return restored;
      });
    }).catch(() => { /* Saved session cards remain visible if the ledger is unavailable. */ });
    return () => controller.abort();
  }, [activeSessionId, getAuthHeaders]);

  useEffect(() => {
    localStorage.setItem(cardsStorageKey, JSON.stringify(cards));
    window.dispatchEvent(new CustomEvent(TERMINAL_STATS_EVENT, {
      detail: computeTerminalSessionStats(cards),
    }));
  }, [cards, cardsStorageKey]);

  const updCard = (id: string, updates: Partial<TradeCard>) =>
    setCards(prev => prev.map(c => c.id === id ? { ...c, ...updates } : c));

  const saveTradeDraft = async (id: string, updates: Partial<TradeCard> = {}) => {
    const selected = cardsRef.current.find(card => card.id === id);
    if (!selected) return false;
    const draftSavedAt = new Date().toISOString();
    let financial: { positionId: string; positionRevision: number; closed: boolean };
    try {
      const next = { ...selected, ...updates };
      financial = await saveTerminalPosition(next, activeSessionId ? String(activeSessionId) : null,
        [next.underlyingAsset || assetPrefix, next.assetSuffix].filter(Boolean).join(' '), getAuthHeaders);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Position save failed', 'error');
      return false;
    }
    const nextCards = cardsRef.current.map(card => card.id === id ? { ...card, ...updates, ...financial, draftSavedAt } : card);
    // saveSession reads the trade draft collection from this session-scoped key.
    // Write it synchronously so the clicked card is the exact version persisted.
    localStorage.setItem(cardsStorageKey, JSON.stringify(nextCards));
    cardsRef.current = nextCards;
    setCards(nextCards);
    window.dispatchEvent(new CustomEvent('netra:position-saved',{detail:{sourceSessionId:activeSessionId}}));
    const saved = await saveSession({ silent: true });
    showToast(saved ? 'Position saved; closed quantities recorded in its portfolio' : 'Position saved, but terminal notes could not be saved. Retry saving.', saved ? 'success' : 'error');
    return saved;
  };


  const addCard=(defaults: Partial<TradeCard>={})=>{
    const sequence=cardsRef.current.reduce((highest,card)=>Math.max(highest,Number(card.sequence)||0),-1)+1;
    const next={...mkCard(sequence),...defaults};
    cardsRef.current=[...cardsRef.current,next];setCards(cardsRef.current);
    return next;
  };
  const removeCard=(id:string)=>setCards(current=>current.filter(card=>card.id!==id));
  return {cards,setCards,updateCard:updCard,addCard,removeCard,saveDraft:saveTradeDraft,getCard:(id:string)=>cardsRef.current.find(card=>card.id===id),assetPrefix,getAuthHeaders};
}
