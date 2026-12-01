import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDropdownInteraction } from '@/hooks/useDropdownInteraction';

import { ActionSpinner } from '@/components/UI/LoadingSpinners';
import { useNetra } from '@/context/NetraContext';
import { useNetraUtils } from '@/hooks/useNetraUtils';
import { API_BASE } from '@/utils/constants';
import StrategyCreateDialog from './StrategyCreateDialog';

export type StrategyVariant = { id: string; name: string; summary: string };
export type StrategyCard = {
  id: string;
  version: string;
  name: string;
  family: string;
  category: string;
  status: string;
  timeframes: string[];
  directions: string[];
  summary: string;
  variants: StrategyVariant[];
  operator_checks: string[];
  warnings: string[];
};
type StrategySelectionRecord = {
  strategy_id: string;
  strategy_version: string;
  strategy_name: string;
  variant_id: string;
  variant_name: string;
  source: string;
  selected_by: string;
  selected_at: string;
};
type SelectionDraft = { strategy_id: string; variant_id: string };

export type StrategyActivity = {
  id: string;
  kind: 'STRATEGY';
  action: 'ADDED' | 'SELECTED' | 'VARIANT_CHANGED' | 'REMOVED';
  strategy_id: string;
  strategy_name: string;
  variant_id?: string;
  variant_name?: string;
  text: string;
  created_at: string;
  created_by?: string;
};

export type StrategySelectionResponse = {
  selections: StrategySelectionRecord[];
  events: StrategyActivity[];
};

function readable(value: string) {
  return value.replaceAll('_', ' ').replace(/\b\w/g, letter => letter.toUpperCase());
}

export const STRATEGY_SELECTIONS_CHANGED_EVENT = 'netra:strategy-selections-changed';

export default function StrategySelection({ embedded = false, actionHost = null, onCreateSetup, createSetupLabel = "Create setup from this strategy" }: { embedded?: boolean; actionHost?: HTMLElement | null; createSetupLabel?: string; onCreateSetup?: (card: StrategyCard, variantId: string) => void }) {
  const { activeSessionId, showToast } = useNetra();
  const { getAuthHeaders } = useNetraUtils();
  const [strategies, setStrategies] = useState<StrategyCard[]>([]);
  const [selections, setSelections] = useState<StrategySelectionRecord[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [adding, setAdding] = useState(false);
  const [creating, setCreating] = useState(false);
  const strategyMenuRef = useDropdownInteraction();

  const selectedIds = useMemo(() => new Set(selections.map(item => item.strategy_id)), [selections]);
  const selectedCards = useMemo(
    () => selections.map(selection => ({ selection, card: strategies.find(strategy => strategy.id === selection.strategy_id) })).filter(item => item.card) as Array<{ selection: StrategySelectionRecord; card: StrategyCard }>,
    [selections, strategies],
  );
  const filteredStrategies = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return strategies;
    return strategies.filter(strategy => [strategy.id, strategy.name, strategy.family, strategy.category].some(value => value.toLowerCase().includes(needle)));
  }, [query, strategies]);

  useEffect(() => {
    if (!activeSessionId) {
      setSelections([]);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    Promise.all([
      fetch(`${API_BASE}/api/strategies`, { headers: getAuthHeaders(), signal: controller.signal }),
      fetch(`${API_BASE}/api/logs/${encodeURIComponent(activeSessionId)}/strategy`, { headers: getAuthHeaders(), signal: controller.signal }),
    ])
      .then(async ([catalogResponse, selectionResponse]) => {
        const catalogBody = await catalogResponse.json().catch(() => ({}));
        const selectionBody = await selectionResponse.json().catch(() => ({}));
        if (!catalogResponse.ok) throw new Error(catalogBody.detail || `Strategy catalogue HTTP ${catalogResponse.status}`);
        if (!selectionResponse.ok) throw new Error(selectionBody.detail || `Strategy selection HTTP ${selectionResponse.status}`);
        setStrategies(Array.isArray(catalogBody.strategies) ? catalogBody.strategies as StrategyCard[] : []);
        setSelections(Array.isArray(selectionBody.selections) ? selectionBody.selections as StrategySelectionRecord[] : []);
      })
      .catch(error => {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        showToast(`Strategies unavailable: ${error instanceof Error ? error.message : 'Unknown error'}`, 'error');
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [activeSessionId, getAuthHeaders, showToast]);

  useEffect(() => {
    const sync = (event: Event) => {
      const detail = (event as CustomEvent<StrategySelectionResponse>).detail;
      if (detail && Array.isArray(detail.selections)) setSelections(detail.selections);
    };
    window.addEventListener(STRATEGY_SELECTIONS_CHANGED_EVENT, sync);
    return () => window.removeEventListener(STRATEGY_SELECTIONS_CHANGED_EVENT, sync);
  }, []);

  const persist = async (drafts: SelectionDraft[], fallback: StrategySelectionRecord[]) => {
    if (!activeSessionId || saving) return;
    setSaving(true);
    try {
      const response = await fetch(`${API_BASE}/api/logs/${encodeURIComponent(activeSessionId)}/strategy`, {
        method: 'PUT',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ selections: drafts }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.detail || `HTTP ${response.status}`);
      const saved = Array.isArray(body.selections) ? body.selections as StrategySelectionRecord[] : [];
      setSelections(saved);
      window.dispatchEvent(new CustomEvent(STRATEGY_SELECTIONS_CHANGED_EVENT, { detail: body }));
    } catch (error) {
      setSelections(fallback);
      showToast(`Strategy update failed: ${error instanceof Error ? error.message : 'Unknown error'}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleStrategy = (strategy: StrategyCard) => {
    if (saving) return;
    const previous = selections;
    const next: SelectionDraft[] = selectedIds.has(strategy.id)
      ? selections.filter(item => item.strategy_id !== strategy.id).map(item => ({ strategy_id: item.strategy_id, variant_id: item.variant_id }))
      : [...selections.map(item => ({ strategy_id: item.strategy_id, variant_id: item.variant_id })), {
          strategy_id: strategy.id,
          variant_id: strategy.variants[0]?.id || '',
        }];
    if (next.some(item => !item.variant_id)) return;
    setSelections(next.map(item => {
      const existing = previous.find(current => current.strategy_id === item.strategy_id);
      const card = strategies.find(current => current.id === item.strategy_id);
      const variant = card?.variants.find(current => current.id === item.variant_id);
      return existing || {
        strategy_id: item.strategy_id,
        strategy_version: card?.version || '',
        strategy_name: card?.name || item.strategy_id,
        variant_id: item.variant_id,
        variant_name: variant?.name || item.variant_id,
        source: 'OPERATOR_SELECTED',
        selected_by: '',
        selected_at: '',
      };
    }));
    void persist(next, previous);
  };

  const changeVariant = (strategyId: string, variantId: string) => {
    if (saving) return;
    const previous = selections;
    const card = strategies.find(strategy => strategy.id === strategyId);
    const variant = card?.variants.find(item => item.id === variantId);
    const optimistic = selections.map(item => item.strategy_id === strategyId ? { ...item, variant_id: variantId, variant_name: variant?.name || variantId } : item);
    const next = optimistic.map(item => ({ strategy_id: item.strategy_id, variant_id: item.variant_id }));
    setSelections(optimistic);
    void persist(next, previous);
  };

  const addSelectedToMaya = async () => {
    if (!activeSessionId || saving || adding || selections.length === 0) return;
    setAdding(true);
    try {
      const response = await fetch(`${API_BASE}/api/logs/${encodeURIComponent(activeSessionId)}/strategy/events`, {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.detail || `HTTP ${response.status}`);
      window.dispatchEvent(new CustomEvent(STRATEGY_SELECTIONS_CHANGED_EVENT, { detail: body }));
      window.dispatchEvent(new CustomEvent('netra:authoritative-memory-changed', { detail: body.memory }));
      showToast(`${selections.length} ${selections.length === 1 ? 'strategy' : 'strategies'} added to Maya`, 'success');
    } catch (error) {
      showToast(`Unable to add strategies: ${error instanceof Error ? error.message : 'Unknown error'}`, 'error');
    } finally {
      setAdding(false);
    }
  };

  if (loading) return <section className="strategy-selection strategy-selection-loading"><ActionSpinner compact label="Loading strategies" /></section>;
  if (!activeSessionId) return null;

  const embeddedHeaderActions = embedded && actionHost ? createPortal(<>
    <details ref={strategyMenuRef} className="strategy-multiselect">
      <summary><span>Browse strategies</span><b aria-hidden="true">▾</b></summary>
      <div className="strategy-multiselect-menu">
        <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search strategy…" aria-label="Search strategies" />
        <div className="strategy-multiselect-options">
          {filteredStrategies.length === 0 && <p className="strategy-menu-empty">No matching strategies.</p>}
          {filteredStrategies.map(strategy => <label key={strategy.id}>
            <input type="checkbox" checked={selectedIds.has(strategy.id)} disabled={saving} onChange={() => toggleStrategy(strategy)} />
            <span><b>{strategy.id}</b><strong>{strategy.name}</strong><small>{strategy.category}</small></span>
          </label>)}
        </div>
      </div>
    </details>
    <button type="button" className="strategy-create-trigger" onClick={() => { strategyMenuRef.current?.removeAttribute('open'); setCreating(true); }}><span>+</span> Create</button>
    <button
      type="button"
      className="strategy-reset-selection"
      disabled={saving || selections.length === 0}
      onClick={() => {
        const previous = selections;
        setSelections([]);
        void persist([], previous);
      }}
    >Reset</button>
    <button type="button" className="strategy-add-event" disabled={saving || adding || selections.length === 0} onClick={addSelectedToMaya}>
      {adding ? 'Saving…' : 'Save'}
    </button>
  </>, actionHost) : null;

  return <section className={`strategy-selection strategy-selection-left${embedded ? ' is-embedded' : ''}`} aria-label="Strategy Monitor">
    {embeddedHeaderActions}
    {(!embedded || selectedCards.length > 0 || saving) && <div className="strategy-selector-row">
      {!embedded && <div className="strategy-selector-title"><span>Strategy Library</span><strong>Select the playbooks relevant to this trade</strong></div>}
      <span className="strategy-active-count">{selections.length ? `${selections.length} active` : 'No active strategy'}</span>
      {embedded && saving && <span className="strategy-save-progress"><ActionSpinner compact label="Saving" /></span>}
      {!embedded && <button type="button" className="strategy-create-trigger" onClick={() => { strategyMenuRef.current?.removeAttribute('open'); setCreating(true); }}><span>+</span> Create</button>}
      {!embedded && <details ref={strategyMenuRef} className="strategy-multiselect">
        <summary><span>Browse strategies</span><b aria-hidden="true">▾</b></summary>
        <div className="strategy-multiselect-menu">
          <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search strategy…" aria-label="Search strategies" />
          <div className="strategy-multiselect-options">
          {filteredStrategies.length === 0 && <p className="strategy-menu-empty">No matching strategies.</p>}
            {filteredStrategies.map(strategy => <label key={strategy.id}>
              <input type="checkbox" checked={selectedIds.has(strategy.id)} disabled={saving} onChange={() => toggleStrategy(strategy)} />
              <span><b>{strategy.id}</b><strong>{strategy.name}</strong><small>{strategy.category}</small></span>
            </label>)}
          </div>
        </div>
      </details>}
      {!embedded && saving && <ActionSpinner compact label="Saving" />}
    </div>}

    {selectedCards.length === 0 ? <div className="strategy-selection-empty"><strong>No active strategy</strong><span>Browse or create a strategy to begin monitoring.</span></div> : (
      <div className="strategy-open-list">
        {selectedCards.map(({ selection, card }) => <details key={card.id} className="strategy-open-card">
          <summary>
            <span><b>{card.id}</b><strong>{card.name}</strong></span>
            <small>{selection.variant_id} · {selection.variant_name}</small>
          </summary>
          <button type="button" className="strategy-card-remove" disabled={saving} aria-label={`Remove ${card.name}`} title="Remove strategy" onClick={() => toggleStrategy(card)}>×</button>
          <div className="strategy-open-body">
            <div className="strategy-open-meta"><span>{card.timeframes.join(' · ')}</span><span>{card.directions.join(' / ')}</span><span>{readable(card.status)}</span></div>
            <p>{card.summary}</p>
            <div className="strategy-variant-list" role="radiogroup" aria-label={`${card.name} variants`}>
              {card.variants.map(variant => <button key={variant.id} type="button" role="radio" aria-checked={selection.variant_id === variant.id} className={selection.variant_id === variant.id ? 'is-active' : ''} disabled={saving} title={variant.summary} onClick={() => changeVariant(card.id, variant.id)}>
                <b>{variant.id}</b><span>{variant.name}</span>
              </button>)}
            </div>
            <div className="strategy-open-checks">{card.operator_checks.map((check, index) => <span key={check}><b>{String(index + 1).padStart(2, '0')}</b>{check}</span>)}</div>
            {card.warnings[0] && <small className="strategy-card-warning">{card.warnings[0]}</small>}
            {onCreateSetup && <button type="button" className="pm-button pm-blue" onClick={() => onCreateSetup(card, selection.variant_id)}>{createSetupLabel}</button>}
          </div>
        </details>)}
      </div>
    )}
    <footer className="strategy-selection-footer">
      <span>{selections.length ? `${selections.length} active ${selections.length === 1 ? 'strategy' : 'strategies'}` : 'Select a strategy to begin monitoring'}</span>
      {!embedded && <button type="button" className="strategy-add-event" disabled={saving || adding || selections.length === 0} onClick={addSelectedToMaya}>
        {adding ? 'Adding…' : 'Add to Maya'}
      </button>}
    </footer>
    {creating && <StrategyCreateDialog onClose={() => setCreating(false)} onCreated={strategy => {
      setStrategies(current => [...current, strategy].sort((left, right) => left.id.localeCompare(right.id)));
    }} />}
  </section>;
}
