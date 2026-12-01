import { createContext, useContext, useState, type ButtonHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import { ActionSpinner } from './LoadingSpinners';

export const SectionNavigationContext = createContext<(() => void) | null>(null);
export const SectionActionPortalContext = createContext<HTMLElement | null | false>(null);

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  action: 'edit' | 'reset' | 'save' | 'next';
  label: string;
  onConfirm?: () => Promise<boolean>;
  advanceOnConfirm?: boolean;
};

export default function SectionActionButton({ action, label, className = '', onConfirm, advanceOnConfirm = true, ...props }: Props) {
  const nextSection = useContext(SectionNavigationContext);
  const actionPortal = useContext(SectionActionPortalContext);
  const [saving, setSaving] = useState(false);
  const accessibleLabel = label;
  const confirmAndAdvance = async () => {
    if (!onConfirm || saving) return;
    setSaving(true);
    try { if (await onConfirm() && advanceOnConfirm) nextSection?.(); }
    finally { setSaving(false); }
  };
  const button = <button {...props} type="button" className={`section-action-icon is-${action} ${className}`} disabled={props.disabled || saving} aria-busy={saving} onClick={onConfirm ? () => void confirmAndAdvance() : props.onClick} aria-label={accessibleLabel} title={accessibleLabel}>
    {saving ? <ActionSpinner micro showLabel={false} label="Saving section" /> : (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {action === 'edit'
          ? <><path d="m16 3 5 5-12 12-6 1 1-6Z" /><path d="m13 6 5 5" /></>
          : action === 'reset'
            ? <><path d="M3 11a9 9 0 1 1 2 7" /><path d="M3 4v7h7" /></>
            : action === 'save'
              ? <><path d="M5 3h12l4 4v14H3V3Z" /><path d="M7 3v6h10V3" /><path d="M7 21v-8h10v8" /></>
              : <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>}
      </svg>
    )}
  </button>;
  if (actionPortal === false) return null;
  return actionPortal ? createPortal(button, actionPortal) : button;
}
