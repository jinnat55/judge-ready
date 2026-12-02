/**
 * The ONLY error type the core layer throws to the UI. Fully implemented (final).
 * UI maps `code` to copy in docs/ARCHITECTURE.md section "Error-state UX".
 */
export type JudgeReadyErrorCode =
  | 'invalid-url'          // parseRepoUrl could not understand the input
  | 'not-found-or-private' // 404 from metadata: repo missing OR private (GitHub cannot tell us which)
  | 'rate-limited'         // 403/429 with x-ratelimit-remaining: 0 (or secondary limit)
  | 'bad-token'            // 401 with a user-supplied token
  | 'empty-repo'           // 409 "Git Repository is empty" or no commits
  | 'network'              // fetch() rejected (offline, CORS, DNS)
  | 'github-error'         // any other non-2xx
  | 'unknown-pack'         // packId not found
  | 'invalid-pack'         // pack references an unknown analyzerId or duplicates rule ids
  | 'aborted';             // AbortSignal fired

export class JudgeReadyError extends Error {
  readonly code: JudgeReadyErrorCode;
  /** For 'rate-limited': ISO time when the limit resets, if known. */
  readonly resetAt?: string;
  /** HTTP status when the error came from GitHub. */
  readonly status?: number;

  constructor(code: JudgeReadyErrorCode, message: string, opts: { resetAt?: string; status?: number; cause?: unknown } = {}) {
    super(message);
    this.name = 'JudgeReadyError';
    this.code = code;
    this.resetAt = opts.resetAt;
    this.status = opts.status;
    if (opts.cause !== undefined) (this as { cause?: unknown }).cause = opts.cause;
  }
}

export function isJudgeReadyError(e: unknown): e is JudgeReadyError {
  return e instanceof JudgeReadyError;
}

/** Helper for stubs. Every call site is a `TODO(sonnet)` to replace. */
export function notImplemented(what: string): never {
  throw new Error(`TODO(sonnet): not implemented: ${what}`);
}
