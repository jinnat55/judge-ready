import type { TreeEntry } from '../types';
import { notImplemented } from '../errors';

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
 * TODO(sonnet): implement.
 */
export function guessLanguages(tree: readonly TreeEntry[]): Record<string, number> {
  return notImplemented(`guessLanguages(${tree.length})`);
}
