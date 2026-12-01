export const EXECUTION_EVENTS_CHANGED_EVENT = 'netra:execution-events-changed';
export const EXECUTION_EVENT_CORRECT_EVENT = 'netra:execution-event-correct';

export type ExecutionEvent = {
  id: string;
  sequence: number;
  kind?: 'OBSERVATION' | 'CORRECTION';
  component_id: string;
  component_name: string;
  record_key?: string;
  timeframe?: string;
  occurred_at: string;
  recorded_at?: string;
  values: Record<string, string | string[]>;
  note?: string;
  status: 'ACTIVE' | 'VOID' | 'SUPERSEDED' | 'PENDING';
  supersedes_event_id?: string;
};

export type ExecutionResponse = {
  events: ExecutionEvent[];
  next_sequence: number;
  current_projection?: Record<string, unknown>;
};
