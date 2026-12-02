import type { AnalyzerFn, RepoSnapshot, SecretFinding } from '../types';
import { isTestOrFixturePath } from '../github/selectKeyFiles';
import { lineAt, outcome } from './util';

export interface SecretPattern {
  id: string;
  label: string;
  severity: 'high' | 'medium';
  /** Must be global (g). If it has a capture group 1, group 1 is the secret value; otherwise the whole match. */
  pattern: RegExp;
}

/**
 * FINAL pattern list. Order matters only for de-duplication (first pattern that covers a span wins).
 * Values that look like placeholders are ignored: see PLACEHOLDER_VALUE_RE.
 */
export const SECRET_PATTERNS: readonly SecretPattern[] = [
  { id: 'aws-access-key-id', label: 'AWS access key ID', severity: 'high', pattern: /\b((?:AKIA|ASIA)[0-9A-Z]{16})\b/g },
  { id: 'github-token', label: 'GitHub token', severity: 'high', pattern: /\b((?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,255}|github_pat_[A-Za-z0-9_]{60,255})\b/g },
  { id: 'openai-key', label: 'OpenAI API key', severity: 'high', pattern: /\b(sk-(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{32,})\b/g },
  { id: 'anthropic-key', label: 'Anthropic API key', severity: 'high', pattern: /\b(sk-ant-[A-Za-z0-9_-]{32,})\b/g },
  { id: 'google-api-key', label: 'Google API key', severity: 'high', pattern: /\b(AIza[0-9A-Za-z_-]{35})\b/g },
  { id: 'stripe-secret', label: 'Stripe secret key', severity: 'high', pattern: /\b((?:sk|rk)_live_[0-9a-zA-Z]{24,})\b/g },
  { id: 'slack-token', label: 'Slack token', severity: 'high', pattern: /\b(xox[abposr]-[0-9A-Za-z-]{10,})\b/g },
  { id: 'huggingface-token', label: 'Hugging Face token', severity: 'high', pattern: /\b(hf_[A-Za-z0-9]{34,})\b/g },
  { id: 'private-key-block', label: 'Private key block', severity: 'high', pattern: /(-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----)/g },
  { id: 'db-url-with-password', label: 'Database URL with password', severity: 'high', pattern: /\b((?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqp):\/\/[^\s:/@'"]+:[^\s@'"]{3,}@[^\s'"]+)/g },
  {
    id: 'generic-assignment',
    label: 'Hard-coded credential',
    severity: 'medium',
    pattern: /\b[A-Za-z0-9_]*?(?:api[_-]?key|apikey|secret(?:[_-]?key)?|access[_-]?token|auth[_-]?token|client[_-]?secret|password|passwd)\b["']?\s*[:=]\s*["']([A-Za-z0-9_\-+/=.]{16,})["']/gi,
  },
];

/** Values matching this are placeholders, not secrets ("your_api_key_here", "xxxx", "<token>", "changeme", "${VAR}"). */
export const PLACEHOLDER_VALUE_RE = /^(?:<.*>|\$\{.*\}|x{6,}|\*{6,}|.*(?:your|example|placeholder|changeme|dummy|sample|insert|replace|todo|fake|test)[_-]?.*)$/i;

/** Example env files that are meant to be committed. */
export const EXAMPLE_ENV_FILE_RE = /(^|\/)\.env\.(example|sample|template|dist|defaults)$/i;

/** Local or obviously fake database URLs ("postgres://user:password@localhost/db") are documentation, not leaks. */
function isPlaceholderDbUrl(url: string, inExampleFile: boolean): boolean {
  const m = /^[a-z+]+:\/\/([^:/@]+):([^@]+)@([^/:?]+)/i.exec(url);
  if (!m) return false;
  const password = (m[2] ?? '').toLowerCase();
  const host = (m[3] ?? '').toLowerCase();
  const local = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|db|postgres|mysql|mongo|redis|database)$/.test(host);
  const fakePassword = /^(password|pass|passwd|postgres|root|admin|secret|changeme|example|mysecretpassword|user|pwd)$/.test(password);
  return fakePassword || (inExampleFile && local);
}

/** Env files that must never be committed (root or nested). `.env.example/.sample/.template` are fine. */
export const COMMITTED_ENV_FILE_RE = /(^|\/)\.env(\.(local|development|production|prod|dev|staging))?$/i;

/**
 * Mask a secret for display. FINAL contract (tested):
 * - length <= 8: '•' repeated length (no characters revealed)
 * - otherwise: first 4 chars + '•' x 8 + ` (${length} chars)`
 * Never reveals more than 4 characters. Example: a 20-character AWS key id becomes its first 4 characters + 8 bullets + ' (20 chars)'.
 */
export function maskSecret(value: string): string {
  if (value.length <= 8) return '•'.repeat(value.length);
  return `${value.slice(0, 4)}${'•'.repeat(8)} (${value.length} chars)`;
}

/**
 * Replace every secret-looking value in a piece of text with its masked form. Use before putting any source line into
 * a snippet. Also masks secret-named query parameters and quoted values assigned to secret-named variables.
 */
export function redactSecrets(text: string): string {
  let out = text;
  for (const sp of SECRET_PATTERNS) {
    out = out.replace(new RegExp(sp.pattern.source, sp.pattern.flags), (full: string, g1: unknown) => {
      const value = typeof g1 === 'string' ? g1 : full;
      return full.replace(value, maskSecret(value));
    });
  }
  out = out.replace(/([?&][A-Za-z0-9_]*(?:key|token|secret|auth|password|passwd|sig)[A-Za-z0-9_]*=)[^&\s"'`)]+/gi, '$1***');
  out = out.replace(
    /(\b[A-Za-z0-9_]*(?:key|secret|token|password|passwd|credential)[A-Za-z0-9_]*["']?\s*[:=]\s*["'`])([^"'`\s]{6,})(["'`])/gi,
    (_m: string, a: string, v: string, c: string) => `${a}${maskSecret(v)}${c}`,
  );
  return out;
}

/**
 * Scan one text file. For every pattern match (skip placeholder values) return a SecretFinding with:
 * line (1-based), maskedValue = maskSecret(value), inTestOrFixture = isTestOrFixturePath(path).
 * De-duplicate identical (patternId, line). Never put the raw value anywhere in the result.
 */
export function scanTextForSecrets(path: string, text: string): SecretFinding[] {
  const found: Array<SecretFinding & { order: number }> = [];
  const isExampleEnv = EXAMPLE_ENV_FILE_RE.test(path);
  const isFirebaseConfig = /\bauthDomain\b|firebaseapp\.com|initializeApp\s*\(/.test(text);
  const spans: Array<[number, number]> = [];
  const seen = new Set<string>();
  const inTest = isTestOrFixturePath(path);
  SECRET_PATTERNS.forEach((sp, order) => {
    for (const m of text.matchAll(new RegExp(sp.pattern.source, sp.pattern.flags))) {
      const value = m[1] ?? m[0];
      if (PLACEHOLDER_VALUE_RE.test(value)) continue;
      if (sp.id === 'db-url-with-password' && isPlaceholderDbUrl(value, isExampleEnv)) continue;
      const firebase = sp.id === 'google-api-key' && isFirebaseConfig;
      const start = (m.index ?? 0) + Math.max(0, m[0].indexOf(value));
      const end = start + value.length;
      if (spans.some(([a, b]) => start < b && end > a)) continue;
      const line = lineAt(text, start);
      const key = `${sp.id}:${line}`;
      if (seen.has(key)) continue;
      seen.add(key);
      spans.push([start, end]);
      found.push({
        patternId: sp.id,
        // Firebase web API keys identify the project and ship to every browser by design; they still need restricting.
        label: firebase ? 'Firebase web API key (public by design; restrict it in Google Cloud)' : sp.label,
        path,
        line,
        maskedValue: maskSecret(value),
        severity: firebase ? 'medium' : sp.severity,
        inTestOrFixture: inTest,
        order,
      });
    }
  });
  return found
    .sort((a, b) => (a.line ?? 0) - (b.line ?? 0) || a.order - b.order)
    .map(({ order: _order, ...f }) => f);
}

/**
 * All findings for the snapshot: scanTextForSecrets over every snapshot.files entry, PLUS one finding per tree blob
 * matching COMMITTED_ENV_FILE_RE (patternId 'committed-env-file', label 'Committed .env file', severity 'high',
 * maskedValue '(file contents not shown)', line undefined).
 */
export function extractSecretFindings(snapshot: RepoSnapshot): SecretFinding[] {
  const out: SecretFinding[] = [];
  for (const path of Object.keys(snapshot.files).sort()) out.push(...scanTextForSecrets(path, snapshot.files[path] ?? ''));
  for (const e of snapshot.tree) {
    if (e.type === 'blob' && COMMITTED_ENV_FILE_RE.test(e.path)) {
      out.push({
        patternId: 'committed-env-file',
        label: 'Committed .env file',
        path: e.path,
        maskedValue: '(file contents not shown)',
        severity: 'high',
        inTestOrFixture: isTestOrFixturePath(e.path),
      });
    }
  }
  return out;
}

/** Shown with every secret finding: masking in this report does not un-leak a value that is already public. */
export const SECRET_EXPOSED_NOTE =
  'Values are masked here, but in a public repository the real value is already exposed to anyone who opened it, so rotate (revoke and replace) it now, then remove it from the code and the git history.';

/**
 * Rule check ("no committed secrets").
 * - fail: any finding with severity 'high' AND !inTestOrFixture.
 * - warn: only medium findings outside tests, or any finding in tests/fixtures.
 * - pass: none. Message includes coverage ("Scanned N of M text files.").
 * Evidence: up to 10 findings, snippet = maskedValue ONLY (never the source line).
 */
export const checkSecrets: AnalyzerFn = (ctx) => {
  const { secretsFindings: findings, coverage } = ctx.facts;
  const cov = `Scanned ${coverage.filesScanned} of ${coverage.textFilesInTree} text files.`;
  const evidence = findings.slice(0, 10).map((f) => ({
    label: `${f.label} in ${f.path}${f.line ? ` line ${f.line}` : ''}${f.inTestOrFixture ? ' (test/fixture)' : ''}`,
    path: f.path,
    line: f.line,
    snippet: f.maskedValue,
  }));
  const high = findings.filter((f) => f.severity === 'high' && !f.inTestOrFixture);
  if (high.length > 0) {
    return outcome.fail(
      `${high.length} value${high.length === 1 ? '' : 's'} resembling a real secret ${high.length === 1 ? 'was' : 'were'} found. ${SECRET_EXPOSED_NOTE} ${cov}`,
      evidence,
    );
  }
  if (findings.length > 0) {
    const inTests = findings.every((f) => f.inTestOrFixture);
    return outcome.warn(
      inTests
        ? `Secret-like values appear only in test or fixture files (values masked). Make sure they are fake. ${cov}`
        : `${findings.length} possible hard-coded credential${findings.length === 1 ? '' : 's'} found. Check whether ${findings.length === 1 ? 'it is' : 'they are'} real. ${SECRET_EXPOSED_NOTE} ${cov}`,
      evidence,
    );
  }
  return outcome.pass(`No patterns resembling common secrets were found. ${cov} Pattern scanning can miss secrets; rotate any key that was ever committed.`);
};

/**
 * Copy of a snapshot that is safe to hand to the UI / put in a report: every secret-looking value in file text and commit
 * messages is masked and the contents of committed .env files are dropped. (The raw snapshot is still what analyzers and the
 * session cache see, so detection keeps working on a cache hit.)
 */
export function redactSnapshot(snapshot: RepoSnapshot): RepoSnapshot {
  const files: Record<string, string> = {};
  for (const [path, text] of Object.entries(snapshot.files)) {
    files[path] = COMMITTED_ENV_FILE_RE.test(path) ? '(contents hidden: committed .env file)' : redactSecrets(text);
  }
  return {
    ...snapshot,
    files,
    commits: snapshot.commits.map((c) => ({
      ...c,
      message: redactSecrets(c.message),
      trailers: c.trailers.map((t) => ({ key: t.key, value: redactSecrets(t.value) })),
    })),
  };
}
