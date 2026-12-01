import { API_BASE } from '@/utils/constants';
import type { AmyaFormulation, AmyaOverview, AmyaRun } from './types';

type HeadersFactory = (extra?: Record<string, string>) => Record<string, string>;

async function responseJson<T>(response: Response): Promise<T> {
  if (response.ok) return response.json() as Promise<T>;
  const payload = await response.json().catch(() => ({}));
  throw new Error(payload.detail || `Backtesting request failed (${response.status})`);
}

export class AmyaService {
  constructor(private readonly headers: HeadersFactory) {}

  async overview(signal?: AbortSignal): Promise<AmyaOverview> {
    return responseJson(await fetch(`${API_BASE}/api/amya/overview`, {headers: this.headers(), signal}));
  }

  async uploadDataset(file: File, asset: string): Promise<void> {
    const body = new FormData();
    body.append('file', file);
    body.append('asset', asset);
    await responseJson(await fetch(`${API_BASE}/api/amya/datasets`, {method: 'POST', headers: this.headers(), body}));
  }

  async deleteDataset(id: string): Promise<void> {
    const response = await fetch(`${API_BASE}/api/amya/datasets/${encodeURIComponent(id)}`, {method: 'DELETE', headers: this.headers()});
    if (!response.ok) await responseJson(response);
  }

  async saveFormulation(document: Record<string, unknown>, id?: string): Promise<AmyaFormulation> {
    const path = id ? `/api/amya/formulations/${encodeURIComponent(id)}` : '/api/amya/formulations';
    return responseJson(await fetch(`${API_BASE}${path}`, {
      method: id ? 'PUT' : 'POST',
      headers: this.headers({'Content-Type': 'application/json'}),
      body: JSON.stringify(document),
    }));
  }

  async run(datasetId: string, formulationId: string, initialCapital: number): Promise<AmyaRun> {
    return responseJson(await fetch(`${API_BASE}/api/amya/runs`, {
      method: 'POST', headers: this.headers({'Content-Type': 'application/json'}),
      body: JSON.stringify({dataset_id: datasetId, formulation_id: formulationId, initial_capital: initialCapital}),
    }));
  }

  async getRun(id: string): Promise<AmyaRun> {
    return responseJson(await fetch(`${API_BASE}/api/amya/runs/${encodeURIComponent(id)}`, {headers: this.headers()}));
  }
}
