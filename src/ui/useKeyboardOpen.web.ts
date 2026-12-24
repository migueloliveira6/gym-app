import { useEffect, useState } from 'react';

const isField = (el: Element | null) => el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;

/** Browsers don't announce the on-screen keyboard: on touch screens it is there while a field has the focus. */
export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!window.matchMedia('(pointer: coarse)').matches) return;
    const update = () => setOpen(isField(document.activeElement));
    // On focusout the next element is not focused yet.
    const later = () => setTimeout(update, 0);
    document.addEventListener('focusin', update);
    document.addEventListener('focusout', later);
    return () => {
      document.removeEventListener('focusin', update);
      document.removeEventListener('focusout', later);
    };
  }, []);
  return open;
}
