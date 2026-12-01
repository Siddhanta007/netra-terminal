import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ActionSpinner } from '@/components/UI/LoadingSpinners';
import type { ArtifactKind, Definition, Publication, ResearchDetail, ResearchItem, ResultReport } from '../types';
import type { TrishulService } from '../service';

function Dialog({ title, busy, close, children }: { title: string; busy: boolean; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('input, button')?.focus();
    return () => previous?.focus();
  }, []);
  return createPortal(<div className="mini-popup-backdrop dark" onMouseDown={event => { if (event.target === event.currentTarget && !busy) close(); }}>
    <div ref={ref} className="mini-popup is-info is-workflow trishul-research-dialog" role="dialog" aria-modal="true" aria-labelledby="trishul-dialog-title" onKeyDown={event => {
      if (event.key === 'Escape' && !busy) { event.stopPropagation(); close(); }
      if (event.key === 'Tab') {
        const fields = Array.from(ref.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex="0"]') || []);
        const first = fields[0]; const last = fields[fields.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    }}>
      <div className="mini-popup-accent" /><div className="mini-popup-body"><h2 id="trishul-dialog-title" className="mini-popup-title">{title}</h2>{children}</div>
    </div>
  </div>, document.body);
}

const split = (value: string) => value.split(',').map(part => part.trim()).filter(Boolean);
const valueText = (value: unknown) => value == null ? '' : typeof value === 'string' ? value : JSON.stringify(value);
type Parameter = { key: string; value: string; type: 'number' | 'text' | 'boolean' | 'structured'; original?: unknown };
const definitionFields: Record<ArtifactKind, Array<[string, string]>> = {
  strategy: [['entry_rule', 'Entry conditions'], ['exit_rule', 'Exit and invalidation'], ['sizing_rule', 'Position sizing'], ['input_requirements', 'Required data and calculations']],
  model: [['algorithm', 'Algorithm / architecture'], ['output_type', 'Prediction output'], ['features', 'Input features'], ['training_period', 'Training period'], ['validation_period', 'Validation period']],
  dataset: [['source_ref', 'Data location / source'], ['columns', 'Available columns'], ['timezone', 'Timezone'], ['coverage', 'Date coverage'], ['quality_notes', 'Quality observations']],
};

export function PublicationDialog({ kind, existing, items, service, close, saved, defaultInstrument = '', defaultTimeframe = '' }: {
  kind: ArtifactKind; existing?: ResearchDetail; items: ResearchItem[]; service: TrishulService; close: () => void; saved: (item: ResearchDetail) => void; defaultInstrument?: string; defaultTimeframe?: string;
}) {
  const prior = existing?.publication;
  const [clientId] = useState(() => crypto.randomUUID());
  const [name, setName] = useState(existing?.name || '');
  const [version, setVersion] = useState(existing ? '' : '0.1');
  const [summary, setSummary] = useState(prior?.summary || '');
  const [notebook, setNotebook] = useState(prior?.notebook_ref || '');
  const [implementation, setImplementation] = useState(prior?.implementation_ref || '');
  const [instruments, setInstruments] = useState(prior?.instruments.join(', ') || defaultInstrument);
  const [timeframes, setTimeframes] = useState(prior?.timeframes.join(', ') || defaultTimeframe);
  const [definition, setDefinition] = useState<Definition>(prior?.definition || {});
  const [dependencies, setDependencies] = useState(prior?.dependencies || []);
  const [parameters, setParameters] = useState<Parameter[]>(() => Object.entries(prior?.parameters || {}).map(([key, value]) => ({ key, value: valueText(value), type: typeof value === 'number' ? 'number' : typeof value === 'boolean' ? 'boolean' : typeof value === 'object' ? 'structured' : 'text', original: value })));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const candidateRefs = [...items.filter(item => item.kind !== 'strategy' && !item.archived && item.id !== existing?.id).map(item => ({ artifact_id: item.id, version: item.latest_version, name: item.name })), ...(existing?.dependency_details || [])]
    .filter((item, index, all) => all.findIndex(other => other.artifact_id === item.artifact_id && other.version === item.version) === index);

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const values: Record<string, unknown> = {};
      for (const parameter of parameters) {
        const key = parameter.key.trim();
        if (!key || key in values) throw new Error('Parameter names must be nonempty and unique');
        const value = parameter.type === 'number' ? Number(parameter.value) : parameter.type === 'boolean' ? parameter.value === 'true' : parameter.type === 'structured' ? parameter.original : parameter.value;
        if (parameter.type === 'number' && (!parameter.value.trim() || !Number.isFinite(value))) throw new Error(`Enter a valid number for ${key}`);
        values[key] = value;
      }
      const payload: Publication = { client_artifact_id: clientId, ...(existing ? { artifact_id: existing.id, expected_revision: existing.revision } : {}),
        kind, name, version, summary, notebook_ref: notebook, implementation_ref: implementation, instruments: split(instruments), timeframes: split(timeframes),
        definition, parameters: values, dependencies };
      saved(await service.publish(payload));
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Publication failed'); }
    finally { setBusy(false); }
  }

  return <Dialog title={existing ? `Publish a new ${kind} version` : `Register ${kind}`} busy={busy} close={close}>
    <form className="tri-registration-form" onSubmit={event => void submit(event)}>
      <fieldset disabled={busy}>
        <div className="tri-form-grid"><label><span>Name</span><input required maxLength={160} value={name} onChange={event => setName(event.target.value)} /></label>
          <label><span>Version</span><input required maxLength={60} value={version} placeholder={existing ? 'Choose a new version' : '0.1'} onChange={event => setVersion(event.target.value)} /></label></div>
        <label><span>{kind === 'dataset' ? 'Description' : 'What does it do?'}</span><textarea rows={2} maxLength={6000} value={summary} onChange={event => setSummary(event.target.value)} /></label>
        <div className="tri-form-grid"><label><span>Notebook reference</span><input placeholder="research/strategy.ipynb or a notebook URL" value={notebook} onChange={event => setNotebook(event.target.value)} /></label>
          <label><span>{kind === 'model' ? 'Model artifact reference' : 'Implementation reference'}</span><input placeholder="Module, file or published artifact reference" value={implementation} onChange={event => setImplementation(event.target.value)} /></label></div>
        <div className="tri-form-grid"><label><span>Instruments / universe</span><input placeholder="Optional, comma separated" value={instruments} onChange={event => setInstruments(event.target.value)} /></label>
          <label><span>Timeframes</span><input placeholder="Optional, comma separated" value={timeframes} onChange={event => setTimeframes(event.target.value)} /></label></div>
        <details className="tri-form-details"><summary>{kind === 'strategy' ? 'Rules and requirements' : kind === 'model' ? 'Model details' : 'Dataset details'}</summary>
          {definitionFields[kind].map(([key, label]) => <label key={key}><span>{label}</span><textarea rows={2} value={valueText(definition[key])} onChange={event => setDefinition(current => ({ ...current, [key]: event.target.value }))} /></label>)}
        </details>
        {kind !== 'dataset' && <details className="tri-form-details" open={parameters.length > 0}><summary>Parameters · {parameters.length}</summary>
          {parameters.map((parameter, index) => <div className="tri-parameter-row" key={index}>
            <input aria-label={`Parameter ${index + 1} name`} placeholder="Name" required value={parameter.key} onChange={event => setParameters(rows => rows.map((row, i) => i === index ? { ...row, key: event.target.value } : row))} />
            <select aria-label={`Parameter ${index + 1} type`} value={parameter.type} disabled={parameter.type === 'structured'} onChange={event => setParameters(rows => rows.map((row, i) => i === index ? { ...row, type: event.target.value as Parameter['type'], value: event.target.value === 'boolean' ? 'false' : '' } : row))}><option value="number">Number</option><option value="text">Text</option><option value="boolean">Boolean</option>{parameter.type === 'structured' && <option value="structured">Structured</option>}</select>
            {parameter.type === 'boolean' ? <select aria-label={`Parameter ${index + 1} value`} value={parameter.value} onChange={event => setParameters(rows => rows.map((row, i) => i === index ? { ...row, value: event.target.value } : row))}><option value="true">True</option><option value="false">False</option></select>
              : <input aria-label={`Parameter ${index + 1} value`} placeholder="Value" type={parameter.type === 'number' ? 'number' : 'text'} step="any" disabled={parameter.type === 'structured'} value={parameter.value} onChange={event => setParameters(rows => rows.map((row, i) => i === index ? { ...row, value: event.target.value } : row))} />}
            <button type="button" aria-label={`Remove parameter ${index + 1}`} onClick={() => setParameters(rows => rows.filter((_, i) => i !== index))}>×</button>
          </div>)}<button type="button" onClick={() => setParameters(rows => [...rows, { key: '', type: 'number', value: '' }])}>+ Parameter</button>
        </details>}
        {candidateRefs.length > 0 && <details className="tri-form-details"><summary>Linked models and datasets · {dependencies.length}</summary>{candidateRefs.map(ref => {
          const selected = dependencies.some(item => item.artifact_id === ref.artifact_id && item.version === ref.version);
          return <label className="tri-checkbox" key={`${ref.artifact_id}:${ref.version}`}><input type="checkbox" checked={selected} onChange={() => setDependencies(current => selected ? current.filter(item => item.artifact_id !== ref.artifact_id || item.version !== ref.version) : [...current, { artifact_id: ref.artifact_id, version: ref.version }])} /><span>{ref.name} · v{ref.version}</span></label>;
        })}</details>}
      </fieldset>
      {error && <p className="tri-error" role="alert">{error}</p>}
      <div className="mini-popup-actions"><button type="button" className="mini-popup-button is-secondary" disabled={busy} onClick={close}>Cancel</button><button className="mini-popup-button is-primary" disabled={busy}>{busy ? <ActionSpinner compact label="Saving" /> : existing ? 'Publish version' : 'Register'}</button></div>
    </form>
  </Dialog>;
}

export function ResultDialog({ detail, service, close, saved }: { detail: ResearchDetail; service: TrishulService; close: () => void; saved: () => void }) {
  const [clientId] = useState(() => crypto.randomUUID());
  const [summary, setSummary] = useState('');
  const [source, setSource] = useState(detail.publication.notebook_ref || '');
  const [status, setStatus] = useState<'COMPLETED' | 'FAILED'>('COMPLETED');
  const [evaluation, setEvaluation] = useState('');
  const [metrics, setMetrics] = useState<Array<{ key: string; value: string; unit: string }>>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const values: Record<string, number> = {}; const units: Record<string, string> = {};
      for (const metric of metrics) {
        const key = metric.key.trim();
        if (!key || key in values || !metric.value.trim() || !Number.isFinite(Number(metric.value))) throw new Error('Metric names must be unique and values must be valid numbers');
        values[key] = Number(metric.value); if (metric.unit.trim()) units[key] = metric.unit.trim();
      }
      const payload: ResultReport = { client_result_id: clientId, artifact_id: detail.id, version: detail.selected_version,
        status, summary, source_ref: source, metrics: values, metric_units: units, evaluation: { notes: evaluation },
        parameters: detail.publication.parameters, dependencies: detail.publication.dependencies };
      await service.report(payload); saved();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Result could not be saved'); }
    finally { setBusy(false); }
  }
  return <Dialog title={`Record result · v${detail.selected_version}`} busy={busy} close={close}>
    <form className="tri-registration-form" onSubmit={event => void submit(event)}><fieldset disabled={busy}>
      <label><span>Notebook / run reference</span><input required value={source} onChange={event => setSource(event.target.value)} /></label>
      <label><span>Outcome</span><select value={status} onChange={event => setStatus(event.target.value as typeof status)}><option value="COMPLETED">Completed</option><option value="FAILED">Failed</option></select></label>
      <label><span>Result summary</span><textarea required rows={3} maxLength={12000} value={summary} onChange={event => setSummary(event.target.value)} /></label>
      <label><span>Evaluation period, split and assumptions</span><textarea rows={3} placeholder="Record the data period, out-of-sample split, costs or relevant limitations." value={evaluation} onChange={event => setEvaluation(event.target.value)} /></label>
      <div className="tri-form-details"><strong>Measured metrics</strong>{metrics.map((metric, index) => <div className="tri-parameter-row" key={index}>
        {(['key', 'value', 'unit'] as const).map(field => <input key={field} aria-label={`Metric ${index + 1} ${field}`} placeholder={field === 'key' ? 'Metric name' : field === 'value' ? 'Measured value' : 'Unit (optional)'} type={field === 'value' ? 'number' : 'text'} step="any" value={metric[field]} onChange={event => setMetrics(rows => rows.map((row, i) => i === index ? { ...row, [field]: event.target.value } : row))} />)}
        <button type="button" aria-label={`Remove metric ${index + 1}`} onClick={() => setMetrics(rows => rows.filter((_, i) => i !== index))}>×</button>
      </div>)}<button type="button" onClick={() => setMetrics(rows => [...rows, { key: '', value: '', unit: '' }])}>+ Metric</button></div>
    </fieldset>{error && <p className="tri-error" role="alert">{error}</p>}
      <div className="mini-popup-actions"><button type="button" className="mini-popup-button is-secondary" disabled={busy} onClick={close}>Cancel</button><button className="mini-popup-button is-primary" disabled={busy}>{busy ? <ActionSpinner compact label="Saving" /> : 'Save result'}</button></div>
    </form>
  </Dialog>;
}
