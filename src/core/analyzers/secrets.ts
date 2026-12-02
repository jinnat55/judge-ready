import type { AnalyzerFn, RepoSnapshot, SecretFinding } from '../types';
import { notImplemented } from '../errors';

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

/** Env files that must never be committed (root or nested). `.env.example/.sample/.template` are fine. */
export const COMMITTED_ENV_FILE_RE = /(^|\/)\.env(\.(local|development|production|prod|dev|staging))?$/i;

/**
 * Mask a secret for display. FINAL contract (tested):
 * - length <= 8: '•' repeated length (no characters revealed)
 * - otherwise: first 4 chars + '•' x 8 + ` (${length} chars)`
 * Never reveals more than 4 characters. Example: maskSecret('AKIAABCDEFGHIJKLMNOP') === 'AKIA•••••••• (20 chars)'.
 * TODO(sonnet): implement.
 */
export function maskSecret(value: string): string {
  return notImplemented(`maskSecret(len=${value.length})`);
}

/**
 * Scan one text file. For every pattern match (skip placeholder values) return a SecretFinding with:
 * line (1-based), maskedValue = maskSecret(value), inTestOrFixture = isTestOrFixturePath(path).
 * De-duplicate identical (patternId, line). Never put the raw value anywhere in the result.
 * TODO(sonnet): implement.
 */
export function scanTextForSecrets(path: string, text: string): SecretFinding[] {
  return notImplemented(`scanTextForSecrets(${path}, ${text.length})`);
}

/**
 * All findings for the snapshot: scanTextForSecrets over every snapshot.files entry, PLUS one finding per tree blob
 * matching COMMITTED_ENV_FILE_RE (patternId 'committed-env-file', label 'Committed .env file', severity 'high',
 * maskedValue '(file contents not shown)', line undefined).
 * TODO(sonnet): implement.
 */
export function extractSecretFindings(snapshot: RepoSnapshot): SecretFinding[] {
  return notImplemented(`extractSecretFindings(${snapshot.repo.repo})`);
}

/**
 * Rule check ("no committed secrets").
 * - fail: any finding with severity 'high' AND !inTestOrFixture.
 * - warn: only medium findings outside tests, or any finding in tests/fixtures.
 * - pass: none. Message MUST include coverage: "Scanned N of M text files." (facts.coverage) and, on pass,
 *   "Pattern scanning can miss secrets; rotate any key that was ever committed."
 * Evidence: up to 10 findings, snippet = maskedValue ONLY (never the source line).
 * TODO(sonnet): implement.
 */
export const checkSecrets: AnalyzerFn = (ctx) => notImplemented(`checkSecrets(${ctx.rule.id})`);
