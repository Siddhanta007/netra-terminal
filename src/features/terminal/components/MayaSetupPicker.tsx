import { useState } from 'react';
import type { MarketObject } from '@/features/pinaka/market/types';

type Props = {
  objects: MarketObject[];
  asset: string;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  disabled: boolean;
};

export default function MayaSetupPicker({ objects, asset, selectedId, onSelect, disabled }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const setups = objects.filter(object => object.type === 'setup');
  const selected = setups.find(setup => setup.id === selectedId);
  const search = query.trim().toLowerCase();
  const results = setups.filter(setup => [
    setup.name, setup.id, setup.timeframe, setup.status, setup.properties.underlyingAsset, setup.properties.direction, asset,
  ].join(' ').toLowerCase().includes(search));

  return (
    <div className="pinaka-maya-setup-picker" onKeyDown={event => {
      if (event.key === 'Escape' && open) setOpen(false);
    }}>
      <button type="button" disabled={disabled} aria-expanded={open} title={selected?.id} onClick={() => {
        setQuery('');
        setOpen(value => !value);
      }}>{selected ? `Setup · ${selected.name} · ${selected.timeframe}` : 'Attach setup'}</button>
      {selectedId && <button type="button" disabled={disabled} aria-label="Remove attached setup" onClick={() => {
        onSelect(null);
        setOpen(false);
      }}>×</button>}
      {open && <div className="pinaka-maya-setup-menu" role="group" aria-label="Saved setups">
        <input autoFocus aria-label="Search saved setups" placeholder="Search name, ID, instrument…" value={query}
          disabled={disabled} onChange={event => setQuery(event.target.value)}
          onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }} />
        <div className="pinaka-maya-setup-results">
          {results.map(setup => (
            <button type="button" disabled={disabled} key={setup.id} aria-pressed={setup.id === selectedId}
              onClick={() => { onSelect(setup.id); setOpen(false); }}>
              <strong>{setup.name}</strong>
              <small>{[setup.id, setup.properties.underlyingAsset || asset, setup.timeframe, setup.properties.direction, setup.status].filter(Boolean).join(' · ')}</small>
            </button>
          ))}
          {!results.length && <p>{setups.length ? 'No matching setups.' : 'Save the market map to attach a setup.'}</p>}
        </div>
      </div>}
    </div>
  );
}
