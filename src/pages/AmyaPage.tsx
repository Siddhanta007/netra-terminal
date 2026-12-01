import { useEffect, useMemo, useState } from 'react';
import ToolPageShell, { ToolPageIntro } from '../components/Layout/ToolPageShell';
import { useNetraUtils } from '../hooks/useNetraUtils';
import { AmyaService } from '../features/amya/service';
import type { AmyaOverview } from '../features/amya/types';
import './amya-page.css';

const ACCENT = '#597b89';

interface AmyaPageProps {
  onBack: () => void;
  openTerminal: () => void;
}

const stages = [
  {
    index: '01',
    title: 'Validate market data',
    body: 'Import chronological OHLCV data, preserve the source values, and expose interval, quality, price, range and volume diagnostics before a run.',
  },
  {
    index: '02',
    title: 'Define numerical logic',
    body: 'Translate an idea into explicit parameters, derived series, events, state transitions, orders, risk constraints and execution assumptions.',
  },
  {
    index: '03',
    title: 'Run deterministic tests',
    body: 'Execute without AI or ML, prevent look-ahead fills, and preserve the configuration, trade ledger, equity curve and metrics for every experiment.',
  },
];

export default function AmyaPage({ onBack, openTerminal }: AmyaPageProps) {
  const { getAuthHeaders } = useNetraUtils();
  const service = useMemo(() => new AmyaService(getAuthHeaders), [getAuthHeaders]);
  const [overview, setOverview] = useState<AmyaOverview | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    service.overview(controller.signal).then(setOverview).catch(() => undefined);
    return () => controller.abort();
  }, [service]);

  const counts = [
    { label: 'Datasets', value: overview?.datasets.length ?? '—' },
    { label: 'Numerical strategies', value: overview?.formulations.length ?? '—' },
    { label: 'Completed runs', value: overview?.runs.length ?? '—' },
  ];

  return (
    <ToolPageShell className="amya-page" graphic="model-trishul" accent={ACCENT} title="Backtesting Engine" description="Deterministic Backtesting Engine" onBack={onBack}>
        <ToolPageIntro label="Historical strategy testing" title={<>Test strategies against<br />historical market data.</>} onOpen={openTerminal}>
          <p>The Backtesting Engine runs executable numerical strategies on historical OHLCV data. Define the entry, exit, risk and cost rules, then inspect the resulting trades and performance.</p>
          <p>Every run preserves its configuration and results. The engine follows your declared rules without AI interpretation inside the test.</p>
        </ToolPageIntro>

        <section className="amya-page-pipeline" aria-label="Backtesting workflow">
          {stages.map(stage => (
            <article key={stage.index}>
              <span>{stage.index}</span>
              <h3>{stage.title}</h3>
              <p>{stage.body}</p>
            </article>
          ))}
        </section>

        <section className="amya-page-runtime">
          <div className="amya-page-runtime-copy">
            <span>Current workspace</span>
            <h2>Research state remains separate from Pinaka and Trishul.</h2>
            <p>Only validated datasets, executable strategy contracts and deterministic run records enter this engine.</p>
          </div>
          <div className="amya-page-counts">
            {counts.map(item => <div key={item.label}><strong>{item.value}</strong><span>{item.label}</span></div>)}
          </div>
        </section>

    </ToolPageShell>
  );
}
