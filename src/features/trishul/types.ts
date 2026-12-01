import type { TradeCard } from '@/features/trades/types';
export type TrishulSection = 'strategies' | 'models' | 'data' | 'activity';
export type ArtifactKind = 'strategy' | 'model' | 'dataset';
export type ArtifactReference = { artifact_id: string; version: string };
export type Definition = Record<string, unknown>;

export interface InstrumentSummary {
  id: string; name: string; symbol: string; timeframe: string;
  development_status: string; runtime_status: string; strategy_count: number;
}
export interface PackageComponent {
  id: string; name: string; kind?: string; stage?: string; purpose?: string;
  depends_on?: string[]; outputs?: string[];
}
export interface StrategyPackage {
  id: string; name: string; version: string; development_status: string;
  summary: string; components: PackageComponent[]; notebook_ref?: string;
  reported_results?: ReportedResult[];
}
export interface RuntimeOutput {
  package_id: string; version: string; provider: string; runtime_status: string; as_of: string | null;
  components: Array<{ id: string; name: string; runtime_status: string; as_of: string | null; values: Record<string, unknown> }>;
}
export interface RuntimeDecision {
  package_id: string; version: string; runtime_status: string; decision: string | null;
  executable: boolean; reason: string;
}
export interface InstrumentPosition {
  client_position_id: string;
  presentation?: Partial<TradeCard>;
  id: string; revision: number; direction: string; execution_mode: string;
  strategy?: { strategy_id: string; name?: string; version?: string };
  state: { status: string; open_quantity: string; average_entry_price: string; realised_net_pnl: string };
  created_at: string;
  executions: Array<{ client_execution_id: string; effect: string; quantity: string; price: string; executed_at: string }>;
}
export interface InstrumentWorkspace {
  selection: { package_id: string | null };
  instrument: InstrumentSummary & { dataset: { description: string; status: string; features: string[] } };
  packages: StrategyPackage[]; outputs: RuntimeOutput[]; decisions: RuntimeDecision[];
  positions: InstrumentPosition[];
  completed_trades: Array<{ id: string; direction: string; quantity: string; exit_price: string; net_pnl: string; closed_at: string; strategy?: { name?: string }; source_position_id: string }>;
}
export interface ExecutionInput {
  client_execution_id: string; effect: 'ENTRY' | 'EXIT'; quantity: string; price: string;
  charges: string; executed_at: string;
}

export interface ResearchItem {
  id: string;
  kind: ArtifactKind;
  name: string;
  summary?: string;
  latest_version: string;
  revision: number;
  archived: boolean;
  updated_at: string;
}

export interface Publication {
  client_artifact_id: string;
  artifact_id?: string;
  expected_revision?: number;
  kind: ArtifactKind;
  name: string;
  version: string;
  summary: string;
  notebook_ref: string;
  implementation_ref: string;
  instruments: string[];
  timeframes: string[];
  parameters: Record<string, unknown>;
  definition: Definition;
  dependencies: ArtifactReference[];
}

export interface ResultReport {
  client_result_id: string;
  artifact_id: string;
  version: string;
  status: 'COMPLETED' | 'FAILED';
  summary: string;
  source_ref: string;
  metrics: Record<string, number>;
  metric_units: Record<string, string>;
  evaluation: Record<string, unknown>;
  parameters: Record<string, unknown>;
  dependencies: ArtifactReference[];
}

export interface ReportedResult extends ResultReport {
  id: string;
  source: 'NOTEBOOK_REPORT';
  updated_at: string;
}

export interface ResearchDetail extends ResearchItem {
  selected_version: string;
  published_versions: string[];
  publication: Publication & { updated_at: string };
  results: ReportedResult[];
  dependency_details: Array<ArtifactReference & { name: string; kind: ArtifactKind; archived: boolean }>;
}

export interface ResearchActivity {
  id: string;
  artifact_id: string;
  version: string;
  action: 'PUBLICATION' | 'RESULT' | 'ARCHIVE';
  message: string;
  updated_at: string;
}

export interface TrishulWorkspace {
  artifacts: ResearchItem[];
  activity: ResearchActivity[];
  selection: { section: TrishulSection; artifact_id: string | null };
}

export const sectionKinds: Record<Exclude<TrishulSection, 'activity'>, ArtifactKind> = { strategies: 'strategy', models: 'model', data: 'dataset' };
export const kindSections: Record<ArtifactKind, Exclude<TrishulSection, 'activity'>> = { strategy: 'strategies', model: 'models', dataset: 'data' };
