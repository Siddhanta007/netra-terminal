const MONO = 'JetBrains Mono, Consolas, monospace';

interface MayaHypothesisPanelProps {
  phaseLabel?: string;
  title?: string;
  fieldLabel: string;
  value: string;
  placeholder?: string;
  editing: boolean;
  awaiting?: boolean;
  busy?: boolean;
  tag?: string;
  tagColor?: string;
  onChange: (value: string) => void;
  onEdit: () => void;
  onReset: () => void;
  onConfirm: () => void;
  editDisabled?: boolean;
  resetDisabled?: boolean;
  confirmDisabled?: boolean;
  editLabel?: string;
  resetLabel?: string;
  confirmLabel?: string;
}

export default function MayaHypothesisPanel({
  phaseLabel,
  title,
  fieldLabel,
  value,
  placeholder,
  editing,
  awaiting = false,
  busy = false,
  tag,
  tagColor = '#93c5fd',
  onChange,
  onEdit,
  onReset,
  onConfirm,
  editDisabled = false,
  resetDisabled = false,
  confirmDisabled = false,
  editLabel = 'Edit',
  resetLabel = 'Reset',
  confirmLabel = 'Confirm',
}: MayaHypothesisPanelProps) {
  return (
    <section className="maya-hypothesis-panel">
      <div className="maya-hypothesis-heading">
        {phaseLabel && (
          <span style={{ color: 'var(--accent)', font: `900 7px ${MONO}`, letterSpacing: '0.2em' }}>{phaseLabel}</span>
        )}
        <span style={{ color: 'rgba(248,250,252,0.92)', font: `900 9px ${MONO}`, letterSpacing: '0.16em', textTransform: 'uppercase' }}>{title}</span>
        <div style={{ flex: 1, height: 1, background: 'rgba(255,255,255,0.075)' }} />
        {tag && (
          <span style={{ color: tagColor, font: `800 7px ${MONO}`, letterSpacing: '0.13em', textTransform: 'uppercase' }}>{tag}</span>
        )}
      </div>

      <div className="terminal-action-bar maya-hypothesis-action-bar">
        <label className="maya-hypothesis-field">
          <span>{fieldLabel}</span>
          <textarea
            rows={3}
            value={value}
            disabled={!editing || awaiting}
            onChange={event => onChange(event.target.value)}
            placeholder={awaiting ? 'Awaiting Maya proposal…' : placeholder}
            className="terminal-note"
          />
        </label>
        <div className="terminal-action-buttons">
          <button type="button" className="btn-edit w-24" disabled={editDisabled} onClick={onEdit}>{editLabel}</button>
          <button type="button" className="btn-reset w-24" disabled={resetDisabled} onClick={onReset}>{resetLabel}</button>
          <button type="button" className="btn-confirm w-40" disabled={confirmDisabled || busy} onClick={onConfirm}>{busy ? 'Confirming…' : confirmLabel}</button>
        </div>
      </div>
    </section>
  );
}
