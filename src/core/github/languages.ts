import type { TreeEntry } from '../types';
import { EXCLUDED_DIRS } from './selectKeyFiles';

/** Extension (lowercase, no dot) -> language display name. FINAL data. */
export const EXTENSION_LANGUAGES: Readonly<Record<string, string>> = {
  ts: 'TypeScript', tsx: 'TypeScript', js: 'JavaScript', jsx: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript',
  py: 'Python', ipynb: 'Jupyter Notebook', rb: 'Ruby', go: 'Go', rs: 'Rust', java: 'Java', kt: 'Kotlin',
  swift: 'Swift', php: 'PHP', cs: 'C#', cpp: 'C++', cc: 'C++', c: 'C', h: 'C', dart: 'Dart',
  vue: 'Vue', svelte: 'Svelte', astro: 'Astro', html: 'HTML', css: 'CSS', scss: 'SCSS', sh: 'Shell',
  ino: 'Arduino', r: 'R', jl: 'Julia', lua: 'Lua', sql: 'SQL',
};

/**
 * Count blob files per language using EXTENSION_LANGUAGES, skipping EXCLUDED_DIRS (see selectKeyFiles.ts).
 * Returns e.g. { TypeScript: 12, CSS: 2 }. Unknown extensions are ignored. No network.
 */
export function guessLanguages(tree: readonly TreeEntry[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const e of tree) {
    if (e.type !== 'blob') continue;
    const segs = e.path.split('/');
    if (segs.slice(0, -1).some((s) => EXCLUDED_DIRS.includes(s))) continue;
    const base = segs[segs.length - 1] ?? '';
    const dot = base.lastIndexOf('.');
    if (dot <= 0) continue;
    const lang = EXTENSION_LANGUAGES[base.slice(dot + 1).toLowerCase()];
    if (lang) counts[lang] = (counts[lang] ?? 0) + 1;
  }
  return counts;
}
