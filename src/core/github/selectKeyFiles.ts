import type { TreeEntry } from '../types';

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
 */
export function selectKeyFiles(
  tree: readonly TreeEntry[],
  opts: { max: number; maxBytes: number },
): { paths: string[]; truncated: boolean } {
  const eligible = tree.filter(
    (e) => e.type === 'blob' && (e.size === undefined || e.size <= opts.maxBytes) && isTextPath(e.path),
  );
  const sizeOf = new Map<string, number>();
  for (const e of eligible) sizeOf.set(e.path, e.size ?? 0);
  const all = eligible.map((e) => e.path);
  const seen = new Set<string>();
  const ordered: string[] = [];
  const add = (p: string): void => {
    if (!seen.has(p)) {
      seen.add(p);
      ordered.push(p);
    }
  };
  const base = (p: string): string => p.slice(p.lastIndexOf('/') + 1);
  const depth = (p: string): number => p.split('/').length;
  const byShallowThenPath = (a: string, b: string): number => depth(a) - depth(b) || (a < b ? -1 : a > b ? 1 : 0);
  const root = (p: string): boolean => !p.includes('/');
  /** Add every path matching `re`, in order of the patterns given, shallow first. */
  const addMatching = (res: RegExp[], only?: (p: string) => boolean): void => {
    for (const re of res) {
      all
        .filter((p) => re.test(p) && (!only || only(p)))
        .sort(byShallowThenPath)
        .forEach(add);
    }
  };

  // 1. Root README (first of the listed names)
  for (const n of ['readme.md', 'readme.mdx', 'readme.rst', 'readme.txt', 'readme']) {
    const hit = all.filter((p) => root(p) && p.toLowerCase() === n).sort()[0];
    if (hit) {
      add(hit);
      break;
    }
  }
  // 2. Root license (first match only)
  const lic = all.filter((p) => root(p) && /^(license|licence|copying)/i.test(p)).sort()[0];
  if (lic) add(lic);
  // 3. Root manifests
  for (const n of ['package.json', 'requirements.txt', 'pyproject.toml', 'pipfile', 'setup.py', 'setup.cfg', 'environment.yml']) {
    all.filter((p) => root(p) && p.toLowerCase() === n).sort().forEach(add);
  }
  // 4. Env templates and committed env files
  for (const n of ['.env.example', '.env.sample', '.env.template', '.env', '.env.local', '.env.production']) {
    all.filter((p) => root(p) && p.toLowerCase() === n).sort().forEach(add);
  }
  // 5. AI config / disclosure docs
  for (const n of ['claude.md', 'agents.md', 'gemini.md', '.cursorrules', '.windsurfrules', '.github/copilot-instructions.md']) {
    all.filter((p) => p.toLowerCase() === n).sort().forEach(add);
  }
  all
    .filter((p) => /\.md$/i.test(p) && (root(p) || /^docs\/[^/]+$/i.test(p)) && /(ai|disclos|depend|third|credit|limitation|acknowledg)/i.test(base(p)))
    .sort(byShallowThenPath)
    .forEach(add);
  // 6. Entry / config candidates
  const entryPatterns: RegExp[] = [
    /^index\.html$/i,
    /^public\/index\.html$/i,
    /^src\/main\.[^/]+$/,
    /^src\/index\.[^/]+$/,
    /^src\/App\.[^/]+$/,
    /^app\/page\.[^/]+$/,
    /^pages\/index\.[^/]+$/,
    /^main\.py$/,
    /^app\.py$/,
    /^manage\.py$/,
    /^server\.[^/]+$/,
    /^index\.js$/,
    /^index\.ts$/,
    /^dockerfile$/i,
    /^procfile$/i,
    /^makefile$/i,
    /^vite\.config\.[^/]+$/,
    /^next\.config\.[^/]+$/,
    /^streamlit_app\.py$/,
  ];
  addMatching(entryPatterns);
  // 7. Monorepo manifests, depth <= 2
  const mono = '(?:apps|packages|frontend|backend|client|server|web|api)';
  addMatching([
    new RegExp(`^${mono}/package\\.json$`),
    new RegExp(`^${mono}/(?:requirements\\.txt|pyproject\\.toml)$`),
    new RegExp(`^${mono}/[^/]+/package\\.json$`),
    new RegExp(`^${mono}/[^/]+/(?:requirements\\.txt|pyproject\\.toml)$`),
  ]);
  // 8 + 9. Remaining source files, tests last
  const isSource = (p: string): boolean => /\.(js|jsx|mjs|cjs|ts|tsx|vue|svelte|py)$/i.test(p);
  const hot = /(api|service|client|config|server|lib|util|hook|store)/i;
  const rank = (a: string, b: string): number =>
    Number(hot.test(b)) - Number(hot.test(a)) ||
    depth(a) - depth(b) ||
    (sizeOf.get(a) ?? 0) - (sizeOf.get(b) ?? 0) ||
    (a < b ? -1 : a > b ? 1 : 0);
  const sources = all.filter((p) => isSource(p) && !seen.has(p));
  sources.filter((p) => !isTestOrFixturePath(p)).sort(rank).forEach(add);
  sources.filter((p) => isTestOrFixturePath(p)).sort(rank).forEach(add);

  const max = Math.max(0, opts.max);
  return { paths: ordered.slice(0, max), truncated: ordered.length > max };
}

const TEXT_EXT_SET = new Set(TEXT_EXTENSIONS);
const TEXT_BASE_SET = new Set(TEXT_BASENAMES.map((b) => b.toLowerCase()));
const EXCLUDED_DIR_SET = new Set(EXCLUDED_DIRS);
const EXCLUDED_BASE_SET = new Set(EXCLUDED_BASENAMES.map((b) => b.toLowerCase()));

/** True if a path is eligible text per the rules above (shared with facts.coverage). */
export function isTextPath(path: string): boolean {
  const segs = path.split('/');
  const name = segs[segs.length - 1] ?? '';
  if (name === '') return false;
  if (segs.slice(0, -1).some((s) => EXCLUDED_DIR_SET.has(s))) return false;
  const lower = name.toLowerCase();
  if (EXCLUDED_BASE_SET.has(lower)) return false;
  if (lower.endsWith('.min.js') || lower.endsWith('.min.css') || lower.endsWith('.map')) return false;
  if (TEXT_BASE_SET.has(lower)) return true;
  if (/^\.env(\..+)?$/.test(lower)) return true;
  if (/^(license|licence|copying)([-._].*)?$/.test(lower)) return true;
  const dot = lower.lastIndexOf('.');
  if (dot <= 0) return false;
  return TEXT_EXT_SET.has(lower.slice(dot + 1));
}

/** True if path looks like test/fixture/example data (used by secrets.inTestOrFixture). */
export function isTestOrFixturePath(path: string): boolean {
  return (
    /(^|\/)(tests?|__tests__|__fixtures__|fixtures?|examples?|e2e|cypress)\//i.test(path) ||
    /\.(test|spec)\.[a-z0-9]+$/i.test(path)
  );
}
