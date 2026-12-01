export interface AmyaDataset {
  id: string;
  name: string;
  asset: string;
  status: 'validated';
  rows: number;
  start: string;
  end: string;
  timeframe: string;
  eda?: {
    quality: Record<string, number>;
    price: Record<string, number>;
    volume: {available: boolean; non_zero_rows: number; mean: number | null; maximum: number | null};
    normalization: string[];
  };
}

export interface AmyaFormulation {
  id: string;
  strategy_id: string;
  variant_id: string;
  name: string;
  timeframe: string;
  status: 'draft' | 'executable';
  [key: string]: unknown;
}

export interface AmyaRun {
  id: string;
  dataset_id: string;
  dataset_name: string;
  formulation_id: string;
  strategy_name: string;
  asset: string;
  timeframe: string;
  created_at: string;
  metrics: Record<string, number | null>;
  trades: Array<Record<string, string | number | null>>;
  equity_curve: Array<{datetime: string; equity: number}>;
}

export type AmyaRunSummary = Omit<AmyaRun, 'trades' | 'equity_curve'>;

export interface AmyaOverview {
  engine: {name: string; version: string; mode: string; ai: boolean; ml: boolean};
  instrument: {scope: string; supported: boolean};
  datasets: AmyaDataset[];
  formulations: AmyaFormulation[];
  runs: AmyaRunSummary[];
}
