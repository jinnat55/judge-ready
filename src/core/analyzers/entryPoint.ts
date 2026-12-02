import type { AnalyzerFn, Confidence, EntryPointFact, RepoSnapshot } from '../types';
import { dockerCommand } from './setup';
import { outcome, readmeText } from './util';

/**
 * Detect entry points (deterministic, highest confidence first, de-duplicated by path):
 *  high:   index.html -> its <script type="module" src="..."> target (resolve leading '/' to repo root) [kind js-main, reason
 *          'Referenced by <script> in index.html'] AND index.html itself [kind html];
 *          package.json "main"/"module" if the file exists in tree [package-main];
 *          package.json scripts.start "node <file>" / "ts-node <file>" / "tsx <file>" target [package-script];
 *          Python file containing `if __name__ == "__main__"` among main.py/app.py/manage.py/streamlit_app.py [python-main];
 *          Dockerfile CMD/ENTRYPOINT that names a file in tree [dockerfile].
 *  medium: conventional names present in tree: src/main.(ts|tsx|js|jsx), src/index.*, app/page.*, pages/index.*, server.*,
 *          index.js, main.py, app.py (no __main__ guard; Flask/FastAPI app object counts as high).
 *  low:    single root *.ipynb [notebook]; single root source file.
 * Monorepos: also look inside dirs of fetched nested package.json files.
 */
export function extractEntryPoints(snapshot: RepoSnapshot): EntryPointFact[] {
  const inTree = new Set<string>();
  for (const e of snapshot.tree) if (e.type === 'blob') inTree.add(e.path);
  for (const p of Object.keys(snapshot.files)) inTree.add(p);
  const has = (p: string): boolean => inTree.has(p);

  const facts: EntryPointFact[] = [];
  const add = (path: string, kind: EntryPointFact['kind'], confidence: Confidence, reason: string): void => {
    facts.push({ path, kind, confidence, reason });
  };

  // Directories that hold a manifest (root + nested depth <= 2)
  const dirs = new Set<string>(['']);
  for (const p of inTree) {
    const m = /^((?:[^/]+\/){1,2})(?:package\.json|requirements[\w.-]*\.txt|pyproject\.toml)$/.exec(p);
    if (m && /^(apps|packages|frontend|backend|client|server|web|api)\//.test(p)) dirs.add((m[1] as string).replace(/\/$/, ''));
  }
  const join = (dir: string, p: string): string => normalise(dir ? `${dir}/${p}` : p);

  // --- high: HTML + module script ---
  for (const htmlPath of ['index.html', 'public/index.html']) {
    const html = snapshot.files[htmlPath];
    if (html === undefined && !has(htmlPath)) continue;
    const dir = htmlPath.includes('/') ? htmlPath.slice(0, htmlPath.lastIndexOf('/')) : '';
    if (html) {
      const target = scriptTarget(html);
      if (target) {
        const resolved = target.startsWith('/') ? normalise(target.slice(1)) : join(dir, target);
        if (has(resolved)) add(resolved, 'js-main', 'high', `Referenced by <script> in ${htmlPath}`);
      }
    }
    add(htmlPath, 'html', 'high', htmlPath === 'index.html' ? 'index.html at the repository root' : 'index.html in public/');
  }

  // --- high: package.json main / scripts ---
  for (const dir of dirs) {
    const pkgPath = join(dir, 'package.json');
    const text = snapshot.files[pkgPath];
    if (!text) continue;
    let pkg: { main?: unknown; module?: unknown; scripts?: Record<string, unknown> } = {};
    try {
      pkg = JSON.parse(text) as typeof pkg;
    } catch {
      continue;
    }
    for (const key of ['main', 'module'] as const) {
      const v = pkg[key];
      if (typeof v === 'string') {
        const f = join(dir, v);
        if (has(f)) add(f, 'package-main', 'high', `${pkgPath} "${key}" points to it`);
      }
    }
    for (const name of ['start', 'dev']) {
      const script = pkg.scripts?.[name];
      if (typeof script !== 'string') continue;
      const m = /\b(?:node|ts-node|tsx|nodemon|bun(?: run)?|deno run)\s+(?:-{1,2}[\w-]+(?:=\S+)?\s+)*([^\s&|;]+\.(?:[cm]?[jt]sx?))\b/.exec(script);
      if (m) {
        const f = join(dir, m[1] as string);
        if (has(f)) add(f, 'package-script', 'high', `Target of the "${name}" script in ${pkgPath}`);
      }
    }
  }

  // --- python ---
  for (const dir of dirs) {
    for (const name of ['main.py', 'app.py', 'manage.py', 'streamlit_app.py']) {
      const f = join(dir, name);
      if (!has(f)) continue;
      const text = snapshot.files[f] ?? '';
      if (/if\s+__name__\s*==\s*['"]__main__['"]/.test(text)) add(f, 'python-main', 'high', `${f} has an \`if __name__ == "__main__"\` guard`);
      else if (name === 'streamlit_app.py') add(f, 'python-main', 'high', 'Streamlit convention: streamlit_app.py');
      else if (/\b\w+\s*=\s*(?:Flask|FastAPI)\s*\(/.test(text)) add(f, 'python-main', 'high', `${f} creates a Flask/FastAPI app object`);
    }
  }
  for (const p of inTree) if (/(^|\/)__main__\.py$/.test(p) && p.split('/').length <= 3) add(p, 'python-main', 'high', 'Python package __main__ module');

  // --- Dockerfile ---
  const dockerfile = snapshot.files['Dockerfile'];
  if (dockerfile) {
    const cmd = dockerCommand(dockerfile);
    if (cmd) {
      const workdir = [...dockerfile.matchAll(/^WORKDIR[ \t]+(\S+)/gim)].map((m) => m[1] as string).pop() ?? '';
      for (const token of cmd.split(/\s+/)) {
        let t = token.replace(/^\.\//, '');
        if (workdir && t.startsWith(`${workdir.replace(/\/$/, '')}/`)) t = t.slice(workdir.replace(/\/$/, '').length + 1);
        t = t.replace(/^\/+/, '');
        if (t && has(t) && /\.\w+$/.test(t)) {
          add(t, 'dockerfile', 'high', 'Named in the Dockerfile CMD/ENTRYPOINT');
          break;
        }
      }
    }
  }

  // --- medium: conventional names ---
  const conventional: Array<[RegExp, EntryPointFact['kind']]> = [
    [/^src\/main\.(?:tsx?|jsx?|mjs)$/, 'js-main'],
    [/^src\/index\.(?:tsx?|jsx?|mjs)$/, 'js-main'],
    [/^app\/page\.(?:tsx?|jsx?)$/, 'js-main'],
    [/^pages\/index\.(?:tsx?|jsx?)$/, 'js-main'],
    [/^server\.(?:tsx?|jsx?|mjs|cjs)$/, 'server'],
    [/^index\.js$/, 'js-main'],
    [/^main\.py$/, 'python-main'],
    [/^app\.py$/, 'python-main'],
    [/^manage\.py$/, 'python-main'],
  ];
  const sortedPaths = [...inTree].sort();
  for (const dir of dirs) {
    for (const [re, kind] of conventional) {
      for (const p of sortedPaths) {
        if (dir && !p.startsWith(`${dir}/`)) continue;
        if (!dir && p.includes('/') && !/^(src|app|pages)\//.test(p)) continue;
        if (!re.test(dir ? p.slice(dir.length + 1) : p)) continue;
        const text = snapshot.files[p] ?? '';
        if (kind === 'server' && /\.listen\s*\(/.test(text)) add(p, 'server', 'high', `${p} calls listen(...)`);
        else add(p, kind, 'medium', 'Conventional entry-point file name');
      }
    }
  }

  // --- low ---
  const rootNotebooks = sortedPaths.filter((p) => !p.includes('/') && /\.ipynb$/i.test(p));
  if (rootNotebooks[0]) add(rootNotebooks[0], 'notebook', 'low', 'Jupyter notebook at the repository root');
  const rootSources = sortedPaths.filter((p) => !p.includes('/') && /\.(js|mjs|cjs|ts|py|go|rs|rb|php|java|sh)$/i.test(p));
  if (rootSources.length === 1) add(rootSources[0] as string, 'other', 'low', 'The only source file at the repository root');

  // de-duplicate by path (keep first), then stable-sort by confidence
  const rank: Record<Confidence, number> = { high: 0, medium: 1, low: 2 };
  const seen = new Set<string>();
  const unique = facts.filter((f) => (seen.has(f.path) ? false : (seen.add(f.path), true)));
  return unique
    .map((f, i) => ({ f, i }))
    .sort((a, b) => rank[a.f.confidence] - rank[b.f.confidence] || a.i - b.i)
    .map((x) => x.f);
}

function normalise(path: string): string {
  const out: string[] = [];
  for (const seg of path.split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') out.pop();
    else out.push(seg);
  }
  return out.join('/');
}

function scriptTarget(html: string): string | null {
  const tags = [...html.matchAll(/<script\b[^>]*>/gi)].map((m) => m[0]);
  const withSrc = tags
    .map((t) => ({ t, src: /\bsrc\s*=\s*["']([^"']+)["']/i.exec(t)?.[1] }))
    .filter((x): x is { t: string; src: string } => !!x.src && !/^(?:[a-z]+:)?\/\//i.test(x.src));
  const mod = withSrc.find((x) => /type\s*=\s*["']module["']/i.test(x.t));
  return (mod ?? withSrc[0])?.src ?? null;
}

/**
 * Check ("a judge can find where the app starts").
 * - pass: >= 1 high-confidence entry point AND README mentions its path or a run command exists.
 * - warn: only medium/low entry points, or high but README never points to it.
 * - unknown: none detected (message suggests naming the entry file in README).
 */
export const checkEntryPoint: AnalyzerFn = (ctx) => {
  const { facts, snapshot } = ctx;
  const eps = facts.entryPoints;
  if (eps.length === 0) {
    return outcome.unknown('No entry point was detected. Name the file where your app starts in the README.');
  }
  const evidence = eps.slice(0, 3).map((e) => ({ label: `${e.path} (${e.reason})`, path: e.path }));
  const text = readmeText(snapshot, facts).toLowerCase();
  const high = eps.filter((e) => e.confidence === 'high');
  const mentions = (e: EntryPointFact): boolean => {
    const base = e.path.split('/').pop() ?? e.path;
    return text.includes(e.path.toLowerCase()) || text.includes(base.toLowerCase());
  };
  if (high.length > 0) {
    if (high.some(mentions) || facts.runCommands.length > 0) {
      return outcome.pass(`Entry point found: ${(high[0] as EntryPointFact).path}, and the README or run commands point a judge to it.`, evidence);
    }
    return outcome.warn(`Entry point found (${(high[0] as EntryPointFact).path}), but the README never says where the app starts or how to run it.`, evidence);
  }
  return outcome.warn(`Only a likely entry point was found (${(eps[0] as EntryPointFact).path}). Say explicitly in the README where the app starts.`, evidence);
};
