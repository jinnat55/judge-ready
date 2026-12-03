import { useSyncExternalStore } from 'react';

/**
 * Light ("Launch morning") / dark ("Night chambers") theme.
 * Default follows prefers-color-scheme (and keeps following it) until the person uses the header toggle.
 * The choice lives in this module's memory only: nothing is written to browser storage, so a reload starts fresh.
 * The theme is applied as data-theme on <html>; tokens.css keys every colour on that attribute.
 */
export type Theme = 'light' | 'dark';

let chosen: Theme | null = null;
let current: Theme = 'light';
const listeners = new Set<() => void>();

function systemTheme(): Theme {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function apply(): void {
  current = chosen ?? systemTheme();
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = current;
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute('content', current === 'dark' ? '#070d10' : '#bfdff4');
  }
  for (const l of listeners) l();
}

/** Call once before the first render (main.tsx) so there is no flash of the wrong theme. */
export function initTheme(): void {
  apply();
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
      if (chosen === null) apply();
    });
  }
}

export function setTheme(t: Theme): void {
  chosen = t;
  apply();
}

export function getTheme(): Theme {
  return current;
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, getTheme, () => 'light');
}
