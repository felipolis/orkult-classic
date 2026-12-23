'use client';

import { type RefObject, useEffect } from 'react';

/** A menu that is open closes with a click anywhere else, or with Esc. */
export function useDismiss(
  holder: RefObject<HTMLElement | null>,
  open: boolean,
  close: () => void,
): void {
  useEffect(() => {
    if (!open) return;
    const clicked = (event: PointerEvent) => {
      if (!holder.current?.contains(event.target as Node)) close();
    };
    const pressed = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('pointerdown', clicked);
    document.addEventListener('keydown', pressed);
    return () => {
      document.removeEventListener('pointerdown', clicked);
      document.removeEventListener('keydown', pressed);
    };
  }, [holder, open, close]);
}
