import type { AnalyzerFn, EnvVarFact, Evidence, RepoSnapshot } from '../types';
import { isTestOrFixturePath } from '../github/selectKeyFiles';
import { redactSecrets } from './secrets';
import { lineAt, outcome, snippet } from './util';

/** FINAL patterns. Capture group 1 = variable name. Apply to every fetched source file (not .md, not .env*). */
export const ENV_READ_PATTERNS: readonly RegExp[] = [
  /\bprocess\.env\.([A-Z_][A-Z0-9_]*)/g,
  /\bprocess\.env\[\s*['"]([A-Z_][A-Z0-9_]*)['"]\s*\]/g,
  /\bimport\.meta\.env\.([A-Z_][A-Z0-9_]*)/g,
  /\bDeno\.env\.get\(\s*['"]([A-Z_][A-Z0-9_]*)['"]/g,
  /\bos\.environ\[\s*['"]([A-Z_][A-Z0-9_]*)['"]\s*\]/g,
  /\bos\.environ\.get\(\s*['"]([A-Z_][A-Z0-9_]*)['"]/g,
  /\bos\.getenv\(\s*['"]([A-Z_][A-Z0-9_]*)['"]/g,
  /\bst\.secrets\[\s*['"]([A-Za-z_][A-Za-z0-9_]*)['"]\s*\]/g,
];
/** Built-ins never reported. */
export const IGNORED_ENV_VARS = new Set(['NODE_ENV', 'MODE', 'DEV', 'PROD', 'SSR', 'BASE_URL', 'PORT', 'HOME', 'PATH', 'PWD', 'CI']);
export const SECRET_NAME_RE = /(KEY|SECRET|TOKEN|PASSWORD|PASS|PRIVATE|CREDENTIAL|AUTH)/i;
/** Env template files that "document" a variable when they contain `NAME=` at line start. */
export const ENV_TEMPLATE_RE = /(^|\/)\.env\.(example|sample|template|dist)$/i;

/**
 * Extract env vars read by code. One EnvVarFact per name (sorted by name), refs with line + masked-safe snippet
 * (the code line, which contains only the variable name, not a value). documentedIn: env template files containing
 * /^NAME\s*=/m, and the README path if README contains the name. looksSecret via SECRET_NAME_RE.
 */
export function extractEnvVars(snapshot: RepoSnapshot, readmePath: string | null): EnvVarFact[] {
  const byName = new Map<string, EnvVarFact>();
  const paths = Object.keys(snapshot.files).sort();
  for (const path of paths) {
    const base = path.split('/').pop() ?? path;
    if (/\.(md|mdx|rst|txt)$/i.test(base) || /^\.env/i.test(base) || isTestOrFixturePath(path)) continue;
    const text = snapshot.files[path] ?? '';
    const lines = text.split('\n');
    for (const re of ENV_READ_PATTERNS) {
      for (const m of text.matchAll(new RegExp(re.source, re.flags))) {
        const name = m[1] as string;
        if (IGNORED_ENV_VARS.has(name)) continue;
        const line = lineAt(text, m.index ?? 0);
        let fact = byName.get(name);
        if (!fact) {
          fact = { name, refs: [], documentedIn: [], looksSecret: SECRET_NAME_RE.test(name) };
          byName.set(name, fact);
        }
        if (!fact.refs.some((r) => r.path === path && r.line === line) && fact.refs.length < 10) {
          fact.refs.push({ path, line, snippet: snippet(redactSecrets(lines[line - 1] ?? ''), 160) });
        }
      }
    }
  }
  const templates = paths.filter((p) => ENV_TEMPLATE_RE.test(p));
  const readme = readmePath ? snapshot.files[readmePath] ?? '' : '';
  for (const fact of byName.values()) {
    const decl = new RegExp(`^\\s*(?:export\\s+)?${fact.name}\\s*=`, 'm');
    for (const t of templates) if (decl.test(snapshot.files[t] ?? '')) fact.documentedIn.push(t);
    if (readmePath && new RegExp(`(?<![A-Za-z0-9_])${fact.name}(?![A-Za-z0-9_])`).test(readme)) fact.documentedIn.push(readmePath);
  }
  return [...byName.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

/**
 * Check ("required environment variables are documented").
 * - pass: no env vars, or all documented.
 * - warn: some undocumented (secret-looking ones first). Never fails.
 */
export const checkEnvVars: AnalyzerFn = (ctx) => {
  const vars = ctx.facts.envVars;
  if (vars.length === 0) return outcome.pass('No environment variables were found in the code that was read.');
  const missing = vars
    .filter((v) => v.documentedIn.length === 0)
    .sort((a, b) => Number(b.looksSecret) - Number(a.looksSecret) || (a.name < b.name ? -1 : 1));
  if (missing.length === 0) return outcome.pass(`All ${vars.length} environment variable${vars.length === 1 ? ' is' : 's are'} documented in .env.example or the README.`);
  const evidence: Evidence[] = missing.slice(0, 10).map((v) => ({
    label: `${v.name} not documented`,
    path: v.refs[0]?.path,
    line: v.refs[0]?.line,
    snippet: v.refs[0]?.snippet,
  }));
  const names = missing.slice(0, 6).map((v) => v.name).join(', ');
  return outcome.warn(
    `${missing.length} of ${vars.length} environment variable${vars.length === 1 ? ' is' : 's are'} read by the code but not documented: ${names}${missing.length > 6 ? ', ...' : ''}. Add them to .env.example (names only) or the README.`,
    evidence,
  );
};
