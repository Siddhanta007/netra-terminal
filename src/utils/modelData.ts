// Static display content for the Model showcase page (per-model cards + slides).

export interface ModelSlide {
  label: string;
  heading: string;
  body: string;
  accent: string;
}

export interface ModelPageData {
  id: string;
  code: string;
  name: string;
  type: string;
  color: string;
  image: string;
  status: 'live' | 'planning';
  slides: ModelSlide[];
  params: { label: string; value: string }[];
}

export const MODEL_DATA: Record<string, ModelPageData> = {
  pinaka: {
    id: 'pinaka',
    code: 'MDL-01',
    name: 'PINAKA',
    type: 'Human-in-the-Loop Retail Trading Model',
    color: '#3267b0',
    image: '/pinaka.avif',
    status: 'live',
    slides: [
      {
        label: 'Build the market view',
        heading: 'Record the evidence that explains the market before looking for a trade.',
        body: "The operator works through higher-timeframe structure, auction state, MMC and trap behaviour, liquidity and SMC references, and the current environment. Pinaka keeps those observations structured and editable so the market view remains explicit instead of living only in the trader's memory.",
        accent: '#3b82f6',
      },
      {
        label: 'Select a strategy',
        heading: 'Match observed evidence to a defined strategy—without inventing a setup afterward.',
        body: "The operator can open a registered Pinaka strategy, choose its variant, review its evidence checks and warnings, or create a private strategy with the same schema. Strategy selection stays separate from live execution, so the setup being traded is clear before a trade is formed.",
        accent: '#2563eb',
      },
      {
        label: 'Work with MAYA',
        heading: 'Invoke the specialist needed for the current decision, or ask MAYA to route the question.',
        body: "Structure, Regime, Environment, Strategy, Trade Formation, and Review agents operate through MAYA's shared chat and memory. Auction, MMC and trap, liquidity and SMC, research, retrieval, vision, and news capabilities can support those agents while the operator keeps control of the decision.",
        accent: '#1d4ed8',
      },
      {
        label: 'Execute and preserve',
        heading: 'Create the trade from the current evidence, then preserve what was known at decision time.',
        body: "A terminal session retains confirmed operator analysis, selected strategies, MAYA history, and live observations. Creating a trade captures that state as the trade's own snapshot; later entry, management, exit, and live-event records remain attached to the trade. Forking starts a new path when the underlying analysis changes.",
        accent: '#1e40af',
      },
    ],
    params: [
      { label: 'Market Analysis', value: 'Structure · auction state · MMC and traps · liquidity / SMC · environment' },
      { label: 'Strategy Work', value: 'Registered library · private strategies · variants · evidence checks' },
      { label: 'MAYA Agents', value: 'Structure · regime · environment · strategy · trade formation · review' },
      { label: 'Session State', value: 'Confirmed analysis · selected strategies · MAYA history · live observations' },
      { label: 'Trade Record', value: 'Creation snapshot · entry · management · exit · outcome' },
      { label: 'Continuity', value: 'Save and resume your market analysis' },
    ],
  },

  trishul: {
    id: 'trishul',
    code: 'MDL-02',
    name: 'TRISHUL',
    type: 'Quantitative Research Engine',
    color: '#a95f22',
    image: '/trishul.avif',
    status: 'planning',
    slides: [
      {
        label: 'What Trishul Will Be',
        heading: 'A quantitative engine for testing whether a trading idea has measurable edge.',
        body: "Trishul will be NETRA's quantitative research engine. It will transform a market observation into a precise hypothesis, a mathematical definition, a reproducible dataset, and a body of statistical evidence. Where Pinaka structures qualitative market intelligence, Trishul will measure whether a defined relationship survives empirical testing.",
        accent: '#f59e0b',
      },
      {
        label: 'Research Pipeline',
        heading: 'Observation becomes a testable and reproducible experiment.',
        body: "The pipeline will move from observation and hypothesis to mathematical definition, dataset construction, feature engineering, statistical analysis, machine-learning comparison, and time-aware walk-forward validation. Every result must be traceable to its data, assumptions, experiment configuration, and out-of-sample performance.",
        accent: '#d97706',
      },
      {
        label: 'Evidence',
        heading: 'A result must quantify usefulness, uncertainty, and robustness.',
        body: "Trishul will report more than directional accuracy. A validated hypothesis must expose probability of success, expected value, confidence and calibration, sensitivity to regime, and performance outside the sample used to discover it. The engine is designed to reject weak ideas as clearly as it accepts useful ones.",
        accent: '#b45309',
      },
      {
        label: 'Intended Capabilities',
        heading: 'Research market state, outcomes, risk, alpha, capital, and execution.',
        body: "Trishul will support regime detection, outcome-probability modelling, time-horizon and volatility forecasting, representation learning, alpha discovery, portfolio optimisation, and execution research. These capabilities share one standard: no hypothesis advances without statistical and out-of-sample evidence.",
        accent: '#92400e',
      },
    ],
    params: [
      { label: 'Model Type', value: 'Quantitative research and validation engine' },
      { label: 'Research Flow', value: 'Hypothesis · definition · data · features · statistics · ML · walk-forward' },
      { label: 'Evidence', value: 'Probability · expected value · calibration · out-of-sample performance' },
      { label: 'Research Scope', value: 'Regime · outcomes · forecasts · alpha · portfolio · execution' },
      { label: 'Decision Rule', value: 'Accept, revise, or reject from measured evidence' },
      { label: 'Status', value: 'In development' },
    ],
  },
};
