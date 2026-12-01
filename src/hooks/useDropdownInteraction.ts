import { useEffect, useRef } from 'react';

/** Interaction shared by disclosure menus; ordinary content disclosures opt out. */
export function useDropdownInteraction() {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (restoreFocus = false) => {
      if (!ref.current?.open) return;
      ref.current.open = false;
      if (restoreFocus) ref.current.querySelector('summary')?.focus();
    };
    const outside = (event: Event) => {
      if (event.target instanceof Node && !ref.current?.contains(event.target)) close();
    };
    const keyboard = (event: KeyboardEvent) => {
      const menu = ref.current;
      if (!menu?.contains(event.target as Node)) return;
      if (event.key === 'Escape' && menu.open) {
        event.preventDefault(); event.stopPropagation(); close(true); return;
      }
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
      const target = event.target as HTMLElement;
      if ((target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) && ['Home', 'End'].includes(event.key)) return;
      if (target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement) return;
      const summary = menu.querySelector('summary');
      if (!menu.open && !summary?.contains(target)) return;
      // Open first so previously hidden menu items can be measured.
      if (!menu.open) {
        menu.open = true;
      }
      const items = Array.from(menu.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input:not(:disabled), [tabindex="0"]'))
        .filter(item => !summary?.contains(item) && item.getClientRects().length > 0);
      if (!items.length) return;
      event.preventDefault();
      const index = items.indexOf(target);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
        : index < 0 ? (event.key === 'ArrowUp' ? items.length - 1 : 0)
        : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items[next].focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', keyboard);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', keyboard);
    };
  }, []);
  return ref;
}
