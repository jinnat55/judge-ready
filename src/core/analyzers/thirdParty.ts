import type { AnalyzerFn, Dependency, RepoSnapshot } from '../types';
import { allDocsText, outcome, param } from './util';

/** Headings that denote a third-party/credits section. */
export const THIRD_PARTY_HEADING_RE =
  /\b(third[- ]party|dependencies|libraries|packages|credits|acknowledg(e)?ments?|built with|tech(nology)? stack|stack|open[- ]source)\b/i;

/**
 * Parse dependency manifests present in snapshot.files (root AND monorepo manifests):
 *  - package.json: dependencies, peerDependencies, optionalDependencies (dev=false); devDependencies (dev=true).
 *  - requirements*.txt: one per line; ignore comments, blank lines, "-r"/"-e"/"--" options and URLs;
 *      name = text before any of [=<>!~;\[ @]; version = the version specifier only (e.g. ">=1.0", "~=2.31"),
 *      with extras ("[socks]") and environment markers ("; python_version>...") removed and trimmed; null if none.
 *  - pyproject.toml: [project].dependencies (PEP 621 array of strings), [project.optional-dependencies] (dev=true for
 *      groups named dev|test|lint|docs), [tool.poetry.dependencies] (skip "python"), [tool.poetry.group.*.dependencies] (dev=true).
 *      Use a minimal line-based TOML reader (no dependency): tables + string arrays + key = "value" / key = {version="..."}.
 *  - Pipfile: [packages] (dev=false), [dev-packages] (dev=true).
 * Malformed manifests are skipped (never throw). De-duplicate by ecosystem+name (keep the first, prefer dev=false).
 * PyPI names normalised per Dependency.name docs.
 */
export function extractDependencies(snapshot: RepoSnapshot): Dependency[] {
  const out: Dependency[] = [];
  const index = new Map<string, number>();
  const push = (d: Dependency): void => {
    const key = `${d.ecosystem}:${d.name}`;
    const at = index.get(key);
    if (at === undefined) {
      index.set(key, out.length);
      out.push(d);
    } else if (out[at]?.dev && !d.dev) {
      out[at] = d;
    }
  };
  const paths = Object.keys(snapshot.files).sort(
    (a, b) => a.split('/').length - b.split('/').length || (a < b ? -1 : a > b ? 1 : 0),
  );
  for (const path of paths) {
    const base = path.split('/').pop() ?? path;
    const text = snapshot.files[path] ?? '';
    try {
      if (base === 'package.json') parsePackageJson(path, text).forEach(push);
      else if (/^requirements[\w.-]*\.txt$/i.test(base)) parseRequirements(path, text).forEach(push);
      else if (base === 'pyproject.toml') parsePyproject(path, text).forEach(push);
      else if (base === 'Pipfile') parsePipfile(path, text).forEach(push);
    } catch {
      /* malformed manifest: skip */
    }
  }
  return out;
}

export function normalisePypiName(name: string): string {
  return name.toLowerCase().replace(/[-_.]+/g, '-');
}

function parsePackageJson(path: string, text: string): Dependency[] {
  let j: unknown;
  try {
    j = JSON.parse(text);
  } catch {
    return [];
  }
  if (!j || typeof j !== 'object') return [];
  const rec = j as Record<string, unknown>;
  const out: Dependency[] = [];
  const read = (key: string, dev: boolean): void => {
    const v = rec[key];
    if (!v || typeof v !== 'object' || Array.isArray(v)) return;
    for (const [name, version] of Object.entries(v as Record<string, unknown>)) {
      out.push({ ecosystem: 'npm', name, version: typeof version === 'string' ? version : null, dev, manifestPath: path });
    }
  };
  read('dependencies', false);
  read('peerDependencies', false);
  read('optionalDependencies', false);
  read('devDependencies', true);
  return out;
}

/** Parse one PEP 508-ish requirement string. Returns null for options, URLs and junk. */
export function parseRequirementSpec(raw: string): { name: string; version: string | null } | null {
  let line = raw.replace(/(^|\s)#.*$/, '').trim();
  if (!line || line.startsWith('-') || /^[a-z+]+:\/\//i.test(line) || line.startsWith('.') || line.startsWith('/')) return null;
  line = line.replace(/\s*;.*$/, '').trim(); // environment markers
  const m = /^([A-Za-z0-9][A-Za-z0-9._-]*)\s*(\[[^\]]*\])?\s*(.*)$/.exec(line);
  if (!m) return null;
  const rest = (m[3] ?? '').trim();
  const version = rest === '' || rest.startsWith('@') ? null : rest.replace(/\s+/g, '');
  return { name: normalisePypiName(m[1] as string), version: version === '' ? null : version };
}

function parseRequirements(path: string, text: string): Dependency[] {
  const out: Dependency[] = [];
  for (const line of text.split(/\r?\n/)) {
    const spec = parseRequirementSpec(line);
    if (spec) out.push({ ecosystem: 'pypi', name: spec.name, version: spec.version, dev: false, manifestPath: path });
  }
  return out;
}

function tomlVersion(v: TomlValue | undefined): string | null {
  if (typeof v === 'string') return v === '*' || v === '' ? null : v;
  if (v && !Array.isArray(v) && typeof v['version'] === 'string') return v['version'] === '*' ? null : v['version'];
  return null;
}

function parsePyproject(path: string, text: string): Dependency[] {
  const toml = parseTomlLite(text);
  const out: Dependency[] = [];
  const addSpecs = (specs: TomlValue | undefined, dev: boolean): void => {
    if (!Array.isArray(specs)) return;
    for (const s of specs) {
      const spec = parseRequirementSpec(s);
      if (spec) out.push({ ecosystem: 'pypi', name: spec.name, version: spec.version, dev, manifestPath: path });
    }
  };
  addSpecs(toml['project']?.['dependencies'], false);
  for (const [group, specs] of Object.entries(toml['project.optional-dependencies'] ?? {})) {
    addSpecs(specs, /^(dev|test|tests|lint|docs)$/i.test(group));
  }
  const addPoetry = (table: Record<string, TomlValue> | undefined, dev: boolean): void => {
    for (const [name, v] of Object.entries(table ?? {})) {
      if (name.toLowerCase() === 'python') continue;
      out.push({ ecosystem: 'pypi', name: normalisePypiName(name), version: tomlVersion(v), dev, manifestPath: path });
    }
  };
  addPoetry(toml['tool.poetry.dependencies'], false);
  addPoetry(toml['tool.poetry.dev-dependencies'], true);
  for (const [table, values] of Object.entries(toml)) {
    if (/^tool\.poetry\.group\.[^.]+\.dependencies$/.test(table)) addPoetry(values, true);
  }
  return out;
}

function parsePipfile(path: string, text: string): Dependency[] {
  const toml = parseTomlLite(text);
  const out: Dependency[] = [];
  const add = (table: Record<string, TomlValue> | undefined, dev: boolean): void => {
    for (const [name, v] of Object.entries(table ?? {})) {
      out.push({ ecosystem: 'pypi', name: normalisePypiName(name), version: tomlVersion(v), dev, manifestPath: path });
    }
  };
  add(toml['packages'], false);
  add(toml['dev-packages'], true);
  return out;
}

/* ---------------- minimal TOML reader (no dependency) ---------------- */

export type TomlValue = string | string[] | Record<string, string>;

function stripTomlComment(line: string): string {
  let quote: string | null = null;
  for (let i = 0; i < line.length; i++) {
    const c = line[i] as string;
    if (quote) {
      if (c === '\\' && quote === '"') i++;
      else if (c === quote) quote = null;
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '#') return line.slice(0, i);
  }
  return line;
}

function bracketBalance(s: string): number {
  let depth = 0;
  let quote: string | null = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i] as string;
    if (quote) {
      if (c === '\\' && quote === '"') i++;
      else if (c === quote) quote = null;
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '[' || c === '{') depth++;
    else if (c === ']' || c === '}') depth--;
  }
  return depth;
}

const TOML_STRING_RE = /"((?:[^"\\]|\\.)*)"|'([^']*)'/g;

function tomlStrings(s: string): string[] {
  return [...s.matchAll(TOML_STRING_RE)].map((m) => (m[1] ?? m[2] ?? '').replace(/\\(["\\])/g, '$1'));
}

function parseTomlValue(raw: string): TomlValue {
  const v = raw.trim();
  if (v.startsWith('[')) return tomlStrings(v);
  if (v.startsWith('{')) {
    const rec: Record<string, string> = {};
    const inner = v.slice(1, v.lastIndexOf('}') === -1 ? undefined : v.lastIndexOf('}'));
    for (const m of inner.matchAll(/([A-Za-z0-9_.-]+|"[^"]+"|'[^']+')\s*=\s*("(?:[^"\\]|\\.)*"|'[^']*'|[^,}]+)/g)) {
      const key = (m[1] as string).replace(/^["']|["']$/g, '');
      const val = (m[2] as string).trim();
      rec[key] = /^["']/.test(val) ? (tomlStrings(val)[0] ?? '') : val;
    }
    return rec;
  }
  if (v.startsWith('"') || v.startsWith("'")) return tomlStrings(v)[0] ?? '';
  return v;
}

/**
 * Tiny TOML subset: [tables], [[array tables]] (treated as tables), key = "string" | ["array"] | {inline = "table"}.
 * Never throws; unknown syntax is skipped. Root keys live under table ''.
 */
export function parseTomlLite(text: string): Record<string, Record<string, TomlValue>> {
  const out: Record<string, Record<string, TomlValue>> = { '': {} };
  let table = '';
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = stripTomlComment(lines[i] as string).trim();
    if (!line) continue;
    const header = /^\[\[?\s*([^\]]+?)\s*\]\]?$/.exec(line);
    if (header) {
      table = (header[1] as string).replace(/\s*\.\s*/g, '.').replace(/"/g, '');
      out[table] ??= {};
      continue;
    }
    const kv = /^("[^"]+"|'[^']+'|[A-Za-z0-9_.-]+)\s*=\s*(.*)$/.exec(line);
    if (!kv) continue;
    const key = (kv[1] as string).replace(/^["']|["']$/g, '');
    let value = kv[2] as string;
    let guard = 0;
    while (bracketBalance(value) > 0 && i + 1 < lines.length && guard++ < 500) {
      i++;
      value += ' ' + stripTomlComment(lines[i] as string).trim();
    }
    (out[table] ??= {})[key] = parseTomlValue(value);
  }
  return out;
}

/* ---------------- rule check ---------------- */

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * True when `name` is mentioned in `text` as a whole word. '-', '_' and '.' inside the name may be written as a space
 * (python-dotenv / "python dotenv"); a trailing ".js"/"js" is optional ("next" matches "Next.js"); scoped npm names
 * match with or without the scope. "react" never matches "reactive".
 */
export function mentionsName(text: string, name: string): boolean {
  const candidates = new Set<string>([name]);
  if (name.includes('/')) candidates.add(name.slice(name.indexOf('/') + 1));
  for (const cand of candidates) {
    const core = cand.replace(/(\.?js)$/i, '');
    if (core.length < 2) {
      if (matchOne(text, cand, false)) return true;
      continue;
    }
    if (matchOne(text, core, true) || matchOne(text, cand, false)) return true;
  }
  return false;
}

function matchOne(text: string, name: string, jsSuffix: boolean): boolean {
  const parts = name.split(/[-_.\s]+/).filter(Boolean).map(escapeRe);
  if (parts.length === 0) return false;
  let body = parts.join('[-_. ]?');
  if (name.startsWith('@')) body = escapeRe(name);
  const re = new RegExp(
    `(?<![A-Za-z0-9_@/.-])${body}${jsSuffix ? '(?:\\.?js)?' : ''}(?![A-Za-z0-9_@/-])(?!\\.[A-Za-z0-9])`,
    'i',
  );
  return re.test(text);
}

const MANIFEST_RE = /(^|\/)(package\.json|requirements[\w.-]*\.txt|pyproject\.toml|Pipfile)$/;

/**
 * Rule check ("third-party libraries are disclosed"). params: { includeDev?: boolean (default false), passRatio?: number (default 0.8) }.
 * See docs/ARCHITECTURE.md; mentions are matched with mentionsName() against README and prose docs.
 */
export const checkThirdParty: AnalyzerFn = (ctx) => {
  const { snapshot, facts, rule } = ctx;
  const includeDev = param<boolean>(rule.params, 'includeDev', false);
  const passRatio = param<number>(rule.params, 'passRatio', 0.8);
  const hasManifest =
    snapshot.tree.some((e) => e.type === 'blob' && MANIFEST_RE.test(e.path)) ||
    Object.keys(snapshot.files).some((p) => MANIFEST_RE.test(p));
  if (!hasManifest) {
    return outcome.unknown('No dependency manifest (package.json, requirements.txt, pyproject.toml) was found.');
  }
  const deps = facts.dependencies.filter((d) => includeDev || !d.dev);
  if (deps.length === 0) return outcome.pass('No third-party dependencies are declared in the manifests that were read.');

  const docs = allDocsText(snapshot);
  const mentioned = deps.filter((d) => mentionsName(docs, d.name));
  const missing = deps.filter((d) => !mentionsName(docs, d.name));
  const ratio = mentioned.length / deps.length;
  const evidence = missing.slice(0, 10).map((d) => ({ label: `Not mentioned: ${d.name}`, path: d.manifestPath }));
  const summary = `${mentioned.length} of ${deps.length} ${deps.length === 1 ? 'dependency is' : 'dependencies are'} named in your README or docs.`;

  if (ratio >= passRatio) return outcome.pass(summary, evidence);
  const section = facts.readmeSections.find((s) => s.level > 0 && THIRD_PARTY_HEADING_RE.test(s.heading));
  if (section) {
    const inSection = deps.filter((d) => mentionsName(section.body, d.name)).length;
    if (inSection / deps.length >= 0.5) return outcome.pass(`${summary} The "${section.heading}" section lists most of them.`, evidence);
  }
  if (mentioned.length === 0) {
    return outcome.fail(
      `${deps.length === 1 ? 'The only dependency is' : `None of the ${deps.length} dependencies are`} named in your README or docs. Judges need a third-party list.`,
      evidence,
    );
  }
  return outcome.warn(`${summary} Name the rest so judges can see what is not your own work.`, evidence);
};
