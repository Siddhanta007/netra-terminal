import { useEffect, useState, type FormEvent } from 'react';

import { useNetra } from '@/context/NetraContext';
import { useNetraUtils } from '@/hooks/useNetraUtils';
import { API_BASE } from '@/utils/constants';
import type { StrategyCard } from './StrategySelection';

type VariantDraft = { name: string; summary: string };

const EMPTY_VARIANT: VariantDraft = { name: '', summary: '' };

function lines(value: string) {
  return value.split('\n').map(item => item.trim()).filter(Boolean);
}

function commaList(value: string) {
  return value.split(',').map(item => item.trim()).filter(Boolean);
}

export default function StrategyCreateDialog({ onClose, onCreated }: {
  onClose: () => void;
  onCreated: (strategy: StrategyCard) => void;
}) {
  const { showToast } = useNetra();
  const { getAuthHeaders } = useNetraUtils();
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [summary, setSummary] = useState('');
  const [timeframes, setTimeframes] = useState('5m');
  const [directions, setDirections] = useState<Array<'bullish' | 'bearish'>>(['bullish', 'bearish']);
  const [variants, setVariants] = useState<VariantDraft[]>([{ ...EMPTY_VARIANT }]);
  const [operatorChecks, setOperatorChecks] = useState('');
  const [warnings, setWarnings] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) onClose();
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [onClose, submitting]);

  const toggleDirection = (direction: 'bullish' | 'bearish') => {
    setDirections(current => current.includes(direction)
      ? current.filter(item => item !== direction)
      : [...current, direction]);
  };

  const updateVariant = (index: number, patch: Partial<VariantDraft>) => {
    setVariants(current => current.map((variant, itemIndex) => itemIndex === index ? { ...variant, ...patch } : variant));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    const parsedTimeframes = commaList(timeframes);
    if (!name.trim() || !category.trim() || !summary.trim()) {
      setError('Name, category and summary are required.');
      return;
    }
    if (!parsedTimeframes.length || !directions.length) {
      setError('Select at least one timeframe and direction.');
      return;
    }
    if (!variants.length || variants.some(variant => !variant.name.trim() || !variant.summary.trim())) {
      setError('Every variant needs a name and summary.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const response = await fetch(`${API_BASE}/api/strategies`, {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          name: name.trim(),
          category: category.trim(),
          timeframes: parsedTimeframes,
          directions,
          summary: summary.trim(),
          variants: variants.map(variant => ({ name: variant.name.trim(), summary: variant.summary.trim() })),
          operator_checks: lines(operatorChecks),
          warnings: lines(warnings),
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.detail || `HTTP ${response.status}`);
      if (!body.strategy) throw new Error('The strategy was created without a strategy card.');
      onCreated(body.strategy as StrategyCard);
      showToast(`${body.strategy.name} added to your Strategy Library`, 'success');
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to create strategy.');
    } finally {
      setSubmitting(false);
    }
  };

  return <div className="mini-popup-backdrop strategy-create-backdrop" role="presentation" onMouseDown={event => {
    if (event.target === event.currentTarget && !submitting) onClose();
  }}>
    <form className="mini-popup is-workflow strategy-create-dialog" role="dialog" aria-modal="true" aria-labelledby="strategy-create-title" onSubmit={submit}>
      <div className="mini-popup-accent" />
      <div className="mini-popup-body">
        <header className="strategy-create-head">
          <div>
            <h2 id="strategy-create-title" className="mini-popup-title">Create strategy</h2>
            <p className="mini-popup-description">Create a private PINAKA strategy using the current Strategy Library contract.</p>
          </div>
          <button type="button" onClick={onClose} disabled={submitting} aria-label="Close strategy creator">×</button>
        </header>

        <div className="strategy-create-grid">
          <label><span>Name</span><input autoFocus value={name} maxLength={160} onChange={event => setName(event.target.value)} placeholder="My liquidity reclaim" /></label>
          <label><span>Category</span><input value={category} maxLength={160} onChange={event => setCategory(event.target.value)} placeholder="Reversal / Structural Failure" /></label>
          <label className="is-wide"><span>Summary</span><textarea value={summary} maxLength={2400} rows={3} onChange={event => setSummary(event.target.value)} placeholder="Describe the strategy in one concise paragraph." /></label>
          <label><span>Timeframes</span><input value={timeframes} onChange={event => setTimeframes(event.target.value)} placeholder="5m, 15m" /><small>Separate multiple values with commas.</small></label>
          <fieldset>
            <legend>Directions</legend>
            <label><input type="checkbox" checked={directions.includes('bullish')} onChange={() => toggleDirection('bullish')} /> Bullish</label>
            <label><input type="checkbox" checked={directions.includes('bearish')} onChange={() => toggleDirection('bearish')} /> Bearish</label>
          </fieldset>
        </div>

        <section className="strategy-create-variants">
          <header><div><strong>Variants</strong><small>At least one variant is required. IDs are generated automatically.</small></div><button type="button" onClick={() => setVariants(current => [...current, { ...EMPTY_VARIANT }])}>+ Add variant</button></header>
          {variants.map((variant, index) => <div className="strategy-create-variant" key={index}>
            <b>{String(index + 1).padStart(2, '0')}</b>
            <input value={variant.name} maxLength={120} onChange={event => updateVariant(index, { name: event.target.value })} placeholder="Variant name" aria-label={`Variant ${index + 1} name`} />
            <input value={variant.summary} maxLength={1200} onChange={event => updateVariant(index, { summary: event.target.value })} placeholder="How this variant differs" aria-label={`Variant ${index + 1} summary`} />
            <button type="button" disabled={variants.length === 1} onClick={() => setVariants(current => current.filter((_, itemIndex) => itemIndex !== index))} aria-label={`Remove variant ${index + 1}`}>×</button>
          </div>)}
        </section>

        <div className="strategy-create-grid is-bottom">
          <label><span>Operator checks</span><textarea value={operatorChecks} rows={5} onChange={event => setOperatorChecks(event.target.value)} placeholder={'One check per line\nReference is registered\nReclaim is confirmed'} /></label>
          <label><span>Warnings</span><textarea value={warnings} rows={5} onChange={event => setWarnings(event.target.value)} placeholder={'One warning per line\nResearch specification; edge is not validated.'} /></label>
        </div>

        {error && <p className="strategy-create-error" role="alert">{error}</p>}
        <div className="mini-popup-actions">
          <button type="button" className="mini-popup-button is-secondary" onClick={onClose} disabled={submitting}>Cancel</button>
          <button type="submit" className="mini-popup-button is-primary" disabled={submitting}>{submitting ? 'Creating…' : 'Create strategy'}</button>
        </div>
      </div>
    </form>
  </div>;
}
