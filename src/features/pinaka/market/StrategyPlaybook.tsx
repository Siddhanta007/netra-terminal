import type { LibraryStrategy } from './types';

type Props = {
  strategy?: LibraryStrategy;
  name: string;
  id: string;
  version: string;
  variantId: string;
  locked?: boolean;
  showName?: boolean;
  onVariantChange?: (id: string) => void;
};

/** The same playbook layout is used when browsing and inspecting a saved card. */
export default function StrategyPlaybook({ strategy, name, id, version, variantId, locked, showName = true, onVariantChange }: Props) {
  const selected = strategy?.variants.find(item => item.id === variantId);
  const preview = !variantId ? strategy?.variants[0] : undefined;
  const variant = selected ?? preview;
  const rules = variant ? [
    { label: 'Trigger', rule: variant.trigger },
    { label: 'Invalidation', rule: variant.invalidation },
    { label: 'Objective', rule: variant.objective },
    { label: 'Expiry', rule: variant.expiry },
  ].filter(item => item.rule) : [];

  return <div className="pm-strategy-playbook">
    <header className="pm-playbook-intro">
      <div className="pm-playbook-meta"><span>{[id, version && `v${version}`].filter(Boolean).join(' · ')}</span>
        {strategy?.category && <span>{strategy.category}</span>}
      </div>
      {showName && <h3>{name}</h3>}
      {strategy?.summary && <p>{strategy.summary}</p>}
      {strategy && <dl className="pm-playbook-scope">
        {!!strategy.timeframes?.length && <div><dt>Playbook timeframes</dt><dd>{strategy.timeframes.join(' · ')}</dd></div>}
        {!!strategy.directions?.length && <div><dt>Direction</dt><dd>{strategy.directions.map(side => side[0].toUpperCase() + side.slice(1)).join(' / ')}</dd></div>}
      </dl>}
    </header>

    {!strategy ? <p className="pm-playbook-notice">The library details for this saved version are unavailable.{variantId && ` Saved variant: ${variantId}.`}</p> : <>
      {!!strategy.variants.length && <section className="pm-playbook-block" aria-label="Execution variant">
        <h4>Execution variant</h4>
        {onVariantChange && <div className="pm-playbook-variants" role="group" aria-label="Choose an execution variant">
          {strategy.variants.map(item => <button type="button" key={item.id} disabled={locked} aria-pressed={variantId === item.id}
            onClick={() => onVariantChange(variantId === item.id ? '' : item.id)}>
            <span>{item.id}</span>{item.name}
          </button>)}
        </div>}
        {variant && <div className="pm-playbook-variant">
          <h5>{preview && <span>Preview · </span>}{variant.id} · {variant.name}</h5>
          {variant.summary && <p>{variant.summary}</p>}
          {!!rules.length && <dl className="pm-playbook-rules">
            {rules.map(({label, rule}) => <div key={label}><dt>{label}</dt><dd>{rule}</dd></div>)}
          </dl>}
        </div>}
        {!variant && variantId && <p className="pm-playbook-notice">Saved variant {variantId} is unavailable.</p>}
        {locked && <p className="pm-playbook-notice">Linked setups retain this playbook and variant.</p>}
      </section>}
      {!!strategy.operator_checks?.length && <section className="pm-playbook-block">
        <h4>Required evidence</h4>
        <ul className="pm-playbook-evidence">{strategy.operator_checks.map(check => <li key={check}>{check}</li>)}</ul>
      </section>}
      {!!strategy.warnings?.length && <details className="pm-playbook-block pm-playbook-caveats">
        <summary>Playbook caveats</summary>
        <ul>{strategy.warnings.map(warning => <li key={warning}>{warning}</li>)}</ul>
      </details>}
    </>}
  </div>;
}
