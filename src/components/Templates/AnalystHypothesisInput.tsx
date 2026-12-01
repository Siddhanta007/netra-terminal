interface AnalystHypothesisInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  disabled?: boolean;
  title?: string;
  helper?: string;
}

export default function AnalystHypothesisInput({
  value,
  onChange,
  placeholder,
  disabled = false,
  title = 'Analyst Hypothesis',
  helper = 'Required before Maya review',
}: AnalystHypothesisInputProps) {
  return (
    <div className="trade-maya-request">
      <div className="trade-maya-request-label">
        <span>{title}</span>
        <small>{helper}</small>
      </div>
      <textarea
        value={value}
        onChange={event => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={title}
        disabled={disabled}
        rows={4}
      />
    </div>
  );
}
