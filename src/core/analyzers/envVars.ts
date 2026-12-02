import type { AnalyzerFn, EnvVarFact, RepoSnapshot } from '../types';
import { notImplemented } from '../errors';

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
 * TODO(sonnet): implement.
 */
export function extractEnvVars(snapshot: RepoSnapshot, readmePath: string | null): EnvVarFact[] {
  return notImplemented(`extractEnvVars(${snapshot.repo.repo}, ${readmePath})`);
}

/**
 * Check ("required environment variables are documented").
 * - pass: no env vars, or all documented.
 * - warn: some undocumented (list them; secret-looking ones first).
 * - fail: never (missing docs is not a disqualifier) — use warn.
 * Evidence: undocumented names with first ref.
 * TODO(sonnet): implement.
 */
export const checkEnvVars: AnalyzerFn = (ctx) => notImplemented(`checkEnvVars(${ctx.rule.id})`);
