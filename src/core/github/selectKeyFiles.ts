import type { TreeEntry } from '../types';
import { notImplemented } from '../errors';

/**
 * Text-file extensions we may fetch and scan. Anything else (images, fonts, archives, lockfiles) is never fetched.
 * Files with no extension are allowed only if their basename is in TEXT_BASENAMES.
 */
export const TEXT_EXTENSIONS: readonly string[] = [
  'md', 'mdx', 'txt', 'rst', 'json', 'toml', 'yaml', 'yml', 'cfg', 'ini', 'env',
  'js', 'jsx', 'mjs', 'cjs', 'ts', 'tsx', 'vue', 'svelte', 'astro', 'html', 'css',
  'py', 'ipynb', 'rb', 'go', 'rs', 'java', 'kt', 'swift', 'php', 'cs', 'dart', 'sh',
];
export const TEXT_BASENAMES: readonly string[] = [
  'LICENSE', 'LICENCE', 'COPYING', 'README', 'Dockerfile', 'Procfile', 'Makefile', 'Pipfile', '.cursorrules', '.env', '.windsurfrules',
];
/** Never fetch anything under these directories (matched as a path segment). */
export const EXCLUDED_DIRS: readonly string[] = [
  'node_modules', 'dist', 'build', 'out', '.next', '.nuxt', 'vendor', 'venv', '.venv', 'env', '__pycache__',
  'coverage', '.git', 'target', 'bin', 'obj', '.turbo', '.cache', 'site-packages',
];
/** Never fetch these basenames (huge, low signal). */
export const EXCLUDED_BASENAMES: readonly string[] = [
  'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'bun.lockb', 'poetry.lock', 'Pipfile.lock', 'uv.lock',
];

/**
 * Choose which files to fetch, in priority order, at most `max` paths. PURE and deterministic.
 *
 * Eligibility: blob, size <= maxBytes (if size known), text per TEXT_EXTENSIONS/TEXT_BASENAMES,
 * not under EXCLUDED_DIRS, not in EXCLUDED_BASENAMES, not *.min.js / *.map.
 * Matching of root names is case-insensitive.
 *
 * Priority tiers (fill in order; within a tier keep the order listed, then shallower path, then path asc):
 *  1. Root README: first of README.md, README.mdx, README.rst, README.txt, README (case-insensitive).
 *  2. Root license: LICENSE*, LICENCE*, COPYING* (first match only).
 *  3. Root manifests: package.json, requirements.txt, pyproject.toml, Pipfile, setup.py, setup.cfg, environment.yml.
 *  4. Root env templates + committed env files: .env.example, .env.sample, .env.template, .env, .env.local, .env.production.
 *  5. AI config / disclosure docs: CLAUDE.md, AGENTS.md, GEMINI.md, .cursorrules, .windsurfrules,
 *     .github/copilot-instructions.md, and any *.md at root or docs/ whose basename matches
 *     /(ai|disclos|depend|third|credit|limitation|acknowledg)/i.
 *  6. Entry / config candidates: index.html, public/index.html, src/main.*, src/index.*, src/App.*, app/page.*,
 *     pages/index.*, main.py, app.py, manage.py, server.*, index.js, index.ts, Dockerfile, Procfile, Makefile,
 *     vite.config.*, next.config.*, streamlit_app.py.
 *  7. Monorepo manifests at depth <= 2: (apps|packages|frontend|backend|client|server|web|api)/package.json,
 *     same dirs + /requirements.txt, /pyproject.toml.
 *  8. Remaining source files (js, jsx, mjs, cjs, ts, tsx, vue, svelte, py), EXCLUDING test/fixture paths
 *     (/(^|\/)(tests?|__tests__|__fixtures__|fixtures|e2e|cypress)\//, /\.(test|spec)\.[a-z]+$/), sorted by:
 *     path matches /(api|service|client|config|server|lib|util|hook|store)/i first, then depth asc, then size asc.
 *  9. Test/fixture source files last (only if space remains).
 *
 * @returns `{ paths, truncated }` where truncated=true if eligible files were left out because of `max`.
 * TODO(sonnet): implement.
 */
export function selectKeyFiles(
  tree: readonly TreeEntry[],
  opts: { max: number; maxBytes: number },
): { paths: string[]; truncated: boolean } {
  return notImplemented(`selectKeyFiles(${tree.length} entries, max=${opts.max})`);
}

/** True if a path is eligible text per the rules above (shared with facts.coverage). TODO(sonnet): implement. */
export function isTextPath(path: string): boolean {
  return notImplemented(`isTextPath(${path})`);
}

/** True if path looks like test/fixture/example data (used by secrets.inTestOrFixture). TODO(sonnet): implement. */
export function isTestOrFixturePath(path: string): boolean {
  // Must match: tests/, test/, __tests__/, __fixtures__/, fixtures/, examples/, e2e/, *.test.*, *.spec.*
  return notImplemented(`isTestOrFixturePath(${path})`);
}
