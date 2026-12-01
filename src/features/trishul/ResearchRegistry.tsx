import { useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { useNetraUtils } from '@/hooks/useNetraUtils';
import { useNetra } from '@/context/NetraContext';
import { setChatInput, setSources } from '@/store/slices/chatSlice';
import { API_BASE } from '@/utils/constants';
import { ActionSpinner } from '@/components/UI/LoadingSpinners';
import { createTrishulService } from './service';
import ResearchDetailView, { Empty, timestamp } from './components/ResearchDetail';
import { PublicationDialog, ResultDialog } from './components/ResearchDialogs';
import { kindSections, sectionKinds, type ArtifactKind, type ResearchDetail, type TrishulSection, type TrishulWorkspace } from './types';
import './trishul.css';

const sections: Array<{ id: TrishulSection; label: string }> = [{ id: 'strategies', label: 'Strategies' }, { id: 'models', label: 'Models' }, { id: 'data', label: 'Data' }, { id: 'activity', label: 'Activity' }];

export default function ResearchRegistry() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { getAuthHeaders, showToast } = useNetraUtils();
  const { setIsAiPaneOpen, setConfirmModal, session, openChatThread, loadChatThreads, isAiLoading } = useNetra();
  const service = useMemo(() => createTrishulService(getAuthHeaders), [getAuthHeaders]);
  const [workspace, setWorkspace] = useState<TrishulWorkspace | null>(null);
  const [section, setSection] = useState<TrishulSection>('strategies');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [version, setVersion] = useState('');
  const [detail, setDetail] = useState<ResearchDetail | null>(null);
  const [tab, setTab] = useState('overview');
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState('');
  const [detailError, setDetailError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [dialog, setDialog] = useState<'register' | 'version' | 'result' | null>(null);
  const [mayaBusy, setMayaBusy] = useState(false);
  const [listWidth, setListWidth] = useState(28);
  const [resizing, setResizing] = useState(false);
  const splitRef = useRef<HTMLDivElement>(null);
  const hydrated = useRef(false);
  const readOnly = session?.userName?.toLowerCase() === 'demo';

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    void service.workspace(controller.signal).then(data => {
      if (controller.signal.aborted) return;
      setWorkspace(data);
      if (!hydrated.current) {
        const savedSection = sections.some(item => item.id === data.selection.section) ? data.selection.section : 'strategies';
        setSection(savedSection);
        const saved = data.artifacts.find(item => item.id === data.selection.artifact_id && !item.archived);
        setSelectedId(saved?.id || data.artifacts.find(item => savedSection !== 'activity' && item.kind === sectionKinds[savedSection] && !item.archived)?.id || null);
        hydrated.current = true;
      }
    }).catch(cause => { if (!controller.signal.aborted) setError(cause.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [service, refresh]);

  useEffect(() => {
    if (!hydrated.current || readOnly) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => { void service.select(section, selectedId, controller.signal).catch(() => { /* Selection pointers do not block research. */ }); }, 300);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [section, selectedId, service, readOnly]);

  useEffect(() => {
    if (!selectedId || section === 'activity') { setDetail(null); return; }
    const controller = new AbortController();
    setDetailLoading(true); setDetailError(''); setDetail(null);
    void service.detail(selectedId, version || undefined, controller.signal).then(value => { if (!controller.signal.aborted) setDetail(value); })
      .catch(cause => { if (!controller.signal.aborted) setDetailError(cause.message); })
      .finally(() => { if (!controller.signal.aborted) setDetailLoading(false); });
    return () => controller.abort();
  }, [selectedId, version, service, refresh, section]);

  function changeSection(next: TrishulSection) {
    setSection(next); setSearch(''); setVersion(''); setTab('overview');
    setSelectedId(next === 'activity' ? null : workspace?.artifacts.find(item => item.kind === sectionKinds[next] && (showArchived || !item.archived))?.id || null);
  }

  function select(id: string) {
    const item = workspace?.artifacts.find(value => value.id === id);
    if (!item) return;
    setSection(kindSections[item.kind]); setSelectedId(id); setVersion(''); setTab('overview');
  }

  function published(item: ResearchDetail) {
    setDialog(null); setSection(kindSections[item.kind]); setSelectedId(item.id); setVersion(item.selected_version); setTab('overview');
    setRefresh(value => value + 1); showToast('Research version saved');
  }

  function archive() {
    if (!detail) return;
    setConfirmModal({ title: detail.archived ? 'Restore this item?' : 'Archive this item?',
      desc: `${detail.name} and its published versions will remain available in research history.`,
      confirmText: detail.archived ? 'Restore' : 'Archive', isDanger: false,
      onConfirm: async () => {
        try { await service.archive(detail.id, !detail.archived, detail.revision); setRefresh(value => value + 1); }
        catch (cause) { showToast(cause instanceof Error ? cause.message : 'Update failed', 'error'); throw cause; }
      } });
  }

  async function askMaya() {
    if (!detail || mayaBusy || isAiLoading) return;
    setMayaBusy(true);
    const key = `netra:trishul:maya:${session?.userName}:${detail.id}:${detail.selected_version}`;
    try {
      const prior = sessionStorage.getItem(key);
      if (prior && await openChatThread(prior)) { dispatch(setSources(['information'])); setIsAiPaneOpen(true); return; }
      const response = await fetch(`${API_BASE}/api/chat/new`, { method: 'POST', headers: getAuthHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ title: `Trishul · ${detail.name} · v${detail.selected_version}` }) });
      if (!response.ok) throw new Error('Maya conversation could not be opened');
      const thread = await response.json();
      if (!thread.chat_id) throw new Error('Maya conversation could not be opened');
      if (!await openChatThread(thread.chat_id)) throw new Error('Maya conversation could not be opened');
      sessionStorage.setItem(key, thread.chat_id);
      dispatch(setSources(['information']));
      const publication = detail.publication;
      const context = [
        `Review my saved Trishul ${detail.kind}: ${detail.name}, version ${detail.selected_version}.`,
        publication.summary,
        `Definition: ${JSON.stringify(publication.definition)}`,
        `Parameters: ${JSON.stringify(publication.parameters)}`,
        `Inputs: ${[...publication.instruments, ...publication.timeframes].join(', ') || 'Not specified'}.`,
        `Notebook: ${publication.notebook_ref || 'Not specified'}.`,
        detail.results.length ? `Reported notebook results: ${JSON.stringify(detail.results.slice(0, 3).map(result => ({ summary: result.summary, metrics: result.metrics, units: result.metric_units, evaluation: result.evaluation, source: result.source_ref })))}` : 'No measured results have been published.',
        'Identify weaknesses, missing evidence and useful next research steps. Do not infer measured performance from the description. Reply in readable text.',
      ].join('\n\n');
      dispatch(setChatInput(context)); setIsAiPaneOpen(true); void loadChatThreads();
    } catch (cause) { showToast(cause instanceof Error ? cause.message : 'Maya could not open', 'error'); }
    finally { setMayaBusy(false); }
  }

  function resize(clientX: number) {
    const bounds = splitRef.current?.getBoundingClientRect();
    if (bounds?.width) setListWidth(Math.max(20, Math.min(45, (clientX - bounds.left) / bounds.width * 100)));
  }
  const kind: ArtifactKind = section === 'activity' ? 'strategy' : sectionKinds[section];
  const items = (workspace?.artifacts || []).filter(item => item.kind === kind && (showArchived || !item.archived) && `${item.name} ${item.summary || ''}`.toLowerCase().includes(search.toLowerCase()));
  const counts: Record<TrishulSection, number> = {
    strategies: workspace?.artifacts.filter(item => item.kind === 'strategy' && !item.archived).length || 0,
    models: workspace?.artifacts.filter(item => item.kind === 'model' && !item.archived).length || 0,
    data: workspace?.artifacts.filter(item => item.kind === 'dataset' && !item.archived).length || 0,
    activity: workspace?.activity.length || 0,
  };

  return <div className="trishul-terminal">
    <header className="tri-topbar"><div className="tri-brand">TRISHUL <span>Notebook registry</span></div><div className="tri-top-actions">
      <button type="button" className="tri-button" onClick={() => navigate('/products/trishul/terminal')}>Instrument workspace</button>
      <button type="button" className="tri-icon-button" onClick={() => setRefresh(value => value + 1)} disabled={loading} title="Refresh workspace" aria-label="Refresh workspace">↻</button>
      <button type="button" className="tri-icon-button tri-close" onClick={() => navigate('/products/trishul')} title="Back to Trishul" aria-label="Close Trishul terminal">×</button>
    </div></header>
    <nav className="tri-section-nav" aria-label="Research sections">{sections.map(item => <button type="button" key={item.id} aria-current={section === item.id ? 'page' : undefined} onClick={() => changeSection(item.id)}>{item.label}<span>{counts[item.id]}</span></button>)}</nav>
    {error ? <Empty title="Workspace could not load">{error}<button className="tri-button" onClick={() => setRefresh(value => value + 1)}>Retry</button></Empty>
      : loading && !workspace ? <div className="tri-loading"><ActionSpinner label="Loading research workspace" /></div>
        : section === 'activity' ? <main className="tri-activity"><header><h1>Activity</h1><span>Publications and notebook reports</span></header>{workspace?.activity.length ? workspace.activity.map(event => <button key={event.id} type="button" onClick={() => select(event.artifact_id)}><span className="tri-activity-symbol" aria-hidden="true">{event.action === 'RESULT' ? '↗' : event.action === 'ARCHIVE' ? '−' : '+'}</span><span><strong>{event.message}</strong><small>{event.action === 'RESULT' ? 'Notebook report' : 'Registry update'} · v{event.version}</small></span><time>{timestamp(event.updated_at)}</time></button>) : <Empty title="No research activity yet">Registered versions and reported results will appear here.</Empty>}</main>
          : <div ref={splitRef} className={`tri-research-workspace ${resizing ? 'is-resizing' : ''}`} style={{ gridTemplateColumns: `minmax(200px, ${listWidth}fr) 8px minmax(0, ${100 - listWidth}fr)` }}>
            <aside className="tri-item-list"><header><label><span className="sr-only">Search {section}</span><input type="search" placeholder={`Find ${section}…`} value={search} onChange={event => setSearch(event.target.value)} /></label><button className="tri-button tri-primary" type="button" disabled={readOnly} onClick={() => setDialog('register')}>+ Register</button></header>
              <label className="tri-show-archived"><input type="checkbox" checked={showArchived} onChange={event => setShowArchived(event.target.checked)} />Show archived</label>
              <div className="tri-item-scroll">{items.map(item => <button className={`tri-item ${selectedId === item.id ? 'is-selected' : ''}`} type="button" key={item.id} onClick={() => { setSelectedId(item.id); setVersion(''); setTab('overview'); }}><div><strong>{item.name}</strong><span>v{item.latest_version}</span></div><p>{item.summary || `${item.kind === 'dataset' ? 'Dataset' : item.kind === 'model' ? 'Model' : 'Strategy'} definition`}</p><small>{item.archived ? 'Archived' : 'Registered'}<span>{new Date(item.updated_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span></small></button>)}{!items.length && <p className="tri-list-empty">{search ? 'No matching items.' : `No ${showArchived ? '' : 'active '}${section} registered.`}</p>}</div>
            </aside>
            <div className="tri-splitter" role="separator" aria-label="Resize list and details" aria-orientation="vertical" tabIndex={0} aria-valuemin={20} aria-valuemax={45} aria-valuenow={Math.round(listWidth)} onKeyDown={event => { if (['ArrowLeft', 'ArrowRight'].includes(event.key)) { event.preventDefault(); setListWidth(value => Math.max(20, Math.min(45, value + (event.key === 'ArrowLeft' ? -2 : 2)))); } }} onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); setResizing(true); resize(event.clientX); }} onPointerMove={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) resize(event.clientX); }} onPointerUp={event => { event.currentTarget.releasePointerCapture(event.pointerId); setResizing(false); }} onPointerCancel={() => setResizing(false)} onDoubleClick={() => setListWidth(28)} />
            <main className="tri-selected-workspace">{detailLoading ? <div className="tri-loading"><ActionSpinner label="Loading saved version" /></div>
              : detailError ? <Empty title="Could not open this item">{detailError}<button className="tri-button" onClick={() => setRefresh(value => value + 1)}>Retry</button></Empty>
                : !detail ? <Empty title={`Your ${section} belong here`} action={<button className="tri-button tri-primary" disabled={readOnly} onClick={() => setDialog('register')}>Register {kind}</button>}>Select an item or register one from your notebook.</Empty>
                  : <><header className="tri-detail-header"><div className="tri-detail-identity"><span className="tri-eyebrow">{detail.kind}{detail.archived ? ' · Archived' : ''}</span><h1>{detail.name}</h1><label className="tri-version"><span>Version</span><select value={detail.selected_version} aria-label="Published version" onChange={event => setVersion(event.target.value)}>{detail.published_versions.map(value => <option key={value} value={value}>{value}{value === detail.latest_version ? ' · Latest' : ''}</option>)}</select></label></div>
                    <div className="tri-detail-actions"><button className="tri-button" type="button" onClick={() => void askMaya()} disabled={mayaBusy || isAiLoading}>{mayaBusy ? <ActionSpinner compact label="Opening Maya" /> : 'Ask Maya ↗'}</button>
                      {!detail.archived && <button type="button" className="tri-button tri-primary" disabled={readOnly} onClick={() => setDialog('version')}>New version</button>}
                      <button className="tri-button tri-subtle" type="button" disabled={readOnly} onClick={archive}>{detail.archived ? 'Restore' : 'Archive'}</button></div></header>
                    <nav className="tri-detail-tabs" aria-label="Selected item details">{[{ id: 'overview', label: 'Overview' }, ...(kind !== 'dataset' ? [{ id: 'results', label: `Results · ${detail.results.length}` }] : []), { id: 'configuration', label: 'Configuration' }, ...(kind === 'strategy' ? [{ id: 'positions', label: 'Positions' }] : [])].map(item => <button type="button" key={item.id} className={tab === item.id ? 'is-active' : ''} onClick={() => setTab(item.id)}>{item.label}</button>)}{tab === 'results' && <button className="tri-result-add" type="button" disabled={readOnly || detail.archived} onClick={() => setDialog('result')}>+ Record result</button>}</nav>
                    <div className="tri-detail-body"><ResearchDetailView detail={detail} tab={tab} selectDependency={select} /></div>
                  </>}
            </main>
          </div>}
    {(dialog === 'register' || dialog === 'version') && <PublicationDialog kind={kind} existing={dialog === 'version' ? detail || undefined : undefined} items={workspace?.artifacts || []} service={service} close={() => setDialog(null)} saved={published} />}
    {dialog === 'result' && detail && <ResultDialog detail={detail} service={service} close={() => setDialog(null)} saved={() => { setDialog(null); setRefresh(value => value + 1); showToast('Notebook result saved'); }} />}
  </div>;
}
