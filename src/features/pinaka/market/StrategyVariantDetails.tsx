import type { StrategyVariant } from './types';

export default function StrategyVariantDetails({ variant }: { variant?: StrategyVariant }) {
  if (!variant) return null;

  const details = [
    ['Trigger', variant.trigger],
    ['Invalidation', variant.invalidation],
    ['Objective', variant.objective],
    ['Expiry', variant.expiry],
  ].filter(([, value]) => Boolean(value));

  return <>
    {variant.summary && <p className="pm-variant-description">{variant.summary}</p>}
    {details.length > 0 && <dl className="pm-strategy-execution">
      {details.map(([label, value]) => <div key={label}>
        <dt>{label}</dt>
        <dd>{value}</dd>
      </div>)}
    </dl>}
  </>;
}
