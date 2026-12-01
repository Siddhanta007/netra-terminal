import { useEffect, useMemo, useState } from 'react';
import { useNetraUtils } from '@/hooks/useNetraUtils';
import { API_BASE } from '@/utils/constants';
import { ActionSpinner } from '@/components/UI/LoadingSpinners';

export interface MayaCapability {
  id: string;
  name: string;
  display_label: string;
  description: string;
  kind: string;
  workspace: string;
  tools: string[];
  source_keys: string[];
  dependencies: string[];
}

export function useMayaCatalogue() {
  const { getAuthHeaders } = useNetraUtils();
  const [agents, setAgents] = useState<MayaCapability[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    fetch(`${API_BASE}/api/maya/packs`, { headers: getAuthHeaders(), signal: controller.signal })
      .then(async response => { if (!response.ok) throw new Error('The agent library could not load.'); return response.json(); })
      .then(payload => setAgents(Array.isArray(payload.agents) ? payload.agents : []))
      .catch(cause => { if (!controller.signal.aborted) setError(cause.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [getAuthHeaders, retry]);
  return { agents, loading, error, retry: () => setRetry(value => value + 1) };
}

const workspaces: Record<string, string> = { products: 'Product intelligence', shared: 'Shared intelligence', pinaka: 'Pinaka', trishul: 'Trishul', portfolio: 'Rudra' };
const groupFor = (agent: MayaCapability) => agent.workspace === 'shared' ? 'shared' : 'products';
export const MAX_MAYA_PACKS = 4;

export default function MayaAgentDirectory({ agents, selectedIds, onSelect, disabled, loading, error, retry }: {
  agents: MayaCapability[]; selectedIds: string[];
  onSelect: (ids: string[]) => void;
  disabled: boolean; loading: boolean; error: string; retry: () => void;
}) {
  const [filter, setFilter] = useState('');
  const filtered = useMemo(() => agents.filter(agent => `${agent.name} ${agent.description} ${workspaces[agent.workspace] || agent.workspace}`.toLowerCase().includes(filter.toLowerCase())), [agents, filter]);
  const groups = Array.from(new Set(filtered.map(groupFor)));
  return <aside className="maya-directory" aria-label="Maya agents and tools">
    <header><span>Expertise <em>{selectedIds.length ? `${selectedIds.length} / ${MAX_MAYA_PACKS}` : 'Auto'}</em></span><small id="maya-expertise-help">Combine up to four packs, or let Maya choose.</small></header>
    <div className="maya-directory-controls">
      <input type="search" value={filter} onChange={event => setFilter(event.target.value)} placeholder="Find an agent or tool…" aria-label="Find a Maya agent or tool" />
      <button className={`maya-auto-route ${!selectedIds.length ? 'is-selected' : ''}`} type="button" disabled={disabled} aria-pressed={!selectedIds.length} onClick={() => onSelect([])}><span>✦</span><span><strong>Maya · Auto</strong><small>Chooses the expertise your question needs</small></span></button>
    </div>
    <div className="maya-directory-groups" aria-busy={loading}>
      {loading && <div className="maya-directory-feedback"><ActionSpinner compact label="Loading agents" /></div>}
      {error && <div className="maya-directory-feedback" role="alert"><p>{error}</p><button type="button" onClick={retry}>Retry</button></div>}
      {groups.map(workspace => <section key={workspace}><h3>{workspaces[workspace] || workspace}</h3>
        {filtered.filter(agent => groupFor(agent) === workspace).map(agent => {
          const selected = selectedIds.includes(agent.id);
          const atLimit = !selected && selectedIds.length >= MAX_MAYA_PACKS;
          return <button type="button" key={agent.id} className={`maya-agent-row ${selected ? 'is-selected' : ''}`} disabled={disabled || atLimit} aria-pressed={selected} aria-describedby="maya-expertise-help"
            onClick={() => onSelect(selected ? selectedIds.filter(id => id !== agent.id) : [...selectedIds, agent.id])} title={atLimit ? 'Deselect a pack to choose another (maximum four).' : agent.description}>
            <span><strong>{agent.display_label || agent.name}</strong><small>{agent.description}</small></span><i aria-hidden="true">{selected ? '✓' : '+'}</i>
          </button>;
        })}
      </section>)}
      {!loading && !error && !filtered.length && <p>No matching agents or tools.</p>}
      <section className="maya-image-capability"><h3>Image understanding</h3><p>Attach a chart or screenshot to include it in the conversation.</p></section>
    </div>
  </aside>;
}
