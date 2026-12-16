// Light or dark, remembered between visits. Starts from the system setting.
import { useSyncExternalStore } from 'react';
import type { ThemeName } from '../theme.ts';

const KEY = 'orkult-viewer-theme';
const listeners = new Set<() => void>();

function initial(): ThemeName {
  const saved = localStorage.getItem(KEY);
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

let current: ThemeName = initial();
document.documentElement.dataset.theme = current;

export function theme(): ThemeName {
  return current;
}

export function setTheme(next: ThemeName): void {
  if (next === current) return;
  current = next;
  document.documentElement.dataset.theme = next;
  localStorage.setItem(KEY, next);
  for (const listener of listeners) listener();
}

export function useTheme(): ThemeName {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    theme,
  );
}
