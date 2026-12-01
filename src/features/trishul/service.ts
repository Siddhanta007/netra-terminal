import { API_BASE } from '@/utils/constants';
import type { TradeCard } from '@/features/trades/types';
import type { Publication, ResearchDetail, ResultReport, TrishulSection, TrishulWorkspace, InstrumentSummary, InstrumentWorkspace, InstrumentPosition } from './types';

export function createTrishulService(getHeaders: (headers?: Record<string, string>) => Record<string, string>) {
  async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const response = await fetch(`${API_BASE}/api/trishul${path}`, {
      ...options, headers: getHeaders({ 'Content-Type': 'application/json' }),
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(typeof error.detail === 'string' ? error.detail : Array.isArray(error.detail)
        ? error.detail.map((item: { msg: string }) => item.msg).join('. ')
        : `Trishul request failed (${response.status})`);
    }
    return response.json() as Promise<T>;
  }
  return {
    instruments: (signal?: AbortSignal) => request<{ instruments: InstrumentSummary[] }>('/instruments', { signal }),
    instrument: (id: string, signal?: AbortSignal) => request<InstrumentWorkspace>(`/instruments/${encodeURIComponent(id)}/workspace`, { signal }),
    selectPackage: (id: string, packageId: string) => request(`/instruments/${encodeURIComponent(id)}/selection`, { method: 'PATCH', body: JSON.stringify({ package_id: packageId }) }),
    saveCard: (id: string, card: TradeCard) => {
      if (!card.strategy) return Promise.reject(new Error('Choose a strategy package for this position'));
      return request<InstrumentPosition>(`/instruments/${encodeURIComponent(id)}/trade-card`, { method: 'POST', body: JSON.stringify({
        client_position_id: card.id, expected_revision: card.positionRevision || null,
        package_id: card.strategy.strategy_id, package_version: card.strategy.version, card,
      }) });
    },
    workspace: (signal?: AbortSignal) => request<TrishulWorkspace>('/workspace', { signal }),
    detail: (id: string, version?: string, signal?: AbortSignal) => request<ResearchDetail>(`/artifacts/${encodeURIComponent(id)}${version ? `?version=${encodeURIComponent(version)}` : ''}`, { signal }),
    publish: (payload: Publication) => request<ResearchDetail>('/artifacts', { method: 'POST', body: JSON.stringify(payload) }),
    report: (payload: ResultReport) => request('/results', { method: 'POST', body: JSON.stringify(payload) }),
    archive: (id: string, archived: boolean, revision: number) => request(`/artifacts/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ archived, expected_revision: revision }) }),
    select: (section: TrishulSection, artifactId: string | null, signal?: AbortSignal) => request('/selection', { method: 'PATCH', body: JSON.stringify({ section, artifact_id: artifactId }), signal }),
  };
}

export type TrishulService = ReturnType<typeof createTrishulService>;
