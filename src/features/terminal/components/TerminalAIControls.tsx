import { useEffect, useId, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState, AppDispatch } from '@/store';
import { setSelectedModel, setModelConfig } from '@/store/slices/modelSlice';
import { useNetra } from '@/context/NetraContext';

export default function TerminalAIControls({ busy, compact = false }: { busy: boolean; compact?: boolean }) {
  const dispatch = useDispatch<AppDispatch>();
  const { AVAILABLE_MODELS } = useNetra();
  const { selectedModel, modelConfig } = useSelector((state: RootState) => state.model);
  const [expanded, setExpanded] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const parametersId = useId();
  const selectedModelName = AVAILABLE_MODELS.find(model => model.id === selectedModel)?.name || selectedModel;
  const compactModelName = selectedModelName.split(',')[0].replace(/^(?:OpenRouter|OpenAI|Anthropic)\s*:\s*/i, '').trim();
  useEffect(() => {
    if (!expanded || !compact) return;
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setExpanded(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setExpanded(false); toggle.current?.focus(); } };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [expanded, compact]);
  return <div ref={root} className={`terminal-ai-controls${compact ? ' is-compact' : ''}`}>
    <div className="terminal-ai-controls-row">
      {!compact && <span className="terminal-ai-controls-title"><i aria-hidden="true">M</i><strong>Maya</strong></span>}
      <label className="terminal-ai-model" title={selectedModelName}>{!compact && <span>Model</span>}
        {compact && <span className="terminal-ai-model-name" aria-hidden="true">{compactModelName}</span>}
        <select aria-label="Terminal AI model" disabled={busy} value={selectedModel} onChange={event => dispatch(setSelectedModel(event.target.value))}>
          {AVAILABLE_MODELS.map(model => <option key={model.id} value={model.id}>{model.name}</option>)}
        </select>
      </label>
      <button ref={toggle} type="button" className="terminal-ai-parameter-toggle" aria-label="Model parameters" title="Model parameters" aria-expanded={expanded} aria-controls={parametersId} onClick={() => setExpanded(value => !value)}>
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
          <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
          <circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" />
        </svg>
      </button>
    </div>
    {expanded && <div id={parametersId} className="terminal-ai-parameters">
      <label>Temperature <output>{modelConfig.temperature.toFixed(2)}</output>
        <input aria-label="AI temperature" type="range" disabled={busy} min="0" max="1" step="0.05" value={modelConfig.temperature} onChange={event => dispatch(setModelConfig({ ...modelConfig, temperature: Number(event.target.value) }))} />
      </label>
      <label>Frequency penalty <output>{(modelConfig.frequency_penalty || 0).toFixed(1)}</output>
        <input aria-label="AI frequency penalty" type="range" disabled={busy} min="0" max="2" step="0.1" value={modelConfig.frequency_penalty || 0} onChange={event => dispatch(setModelConfig({ ...modelConfig, frequency_penalty: Number(event.target.value) }))} />
      </label>
    </div>}
  </div>;
}
