import type { RateLimitInfo, RepoRef, RepoSnapshot, ScanProgress } from '../types';
import { notImplemented } from '../errors';

export interface FetchSnapshotOptions {
  /** Optional GitHub token pasted by the user. In-memory only: send as `Authorization: Bearer <token>`
   *  ONLY to api.github.com. Never to raw.githubusercontent.com, never logged, never cached. */
  token?: string;
  signal?: AbortSignal;
  onProgress?: (p: ScanProgress) => void;
  /** Injected for tests; defaults to globalThis.fetch. */
  fetchImpl?: typeof fetch;
  /** Skip sessionStorage cache (default false). */
  bypassCache?: boolean;
}

export interface FetchSnapshotResult {
  snapshot: RepoSnapshot;
  rateLimit: RateLimitInfo | null;
}

/**
 * Build a RepoSnapshot for a public GitHub repo with a FRUGAL request budget.
 *
 * Exact request sequence (api.github.com, header `Accept: application/vnd.github+json`,
 * `X-GitHub-Api-Version: 2022-11-28`):
 *   1. GET /repos/{owner}/{repo}
 *        -> defaultBranch, canonical owner/repo casing, description, homepage, license.spdx_id, topics, private.
 *        404 -> JudgeReadyError('not-found-or-private'); private === true -> same error.
 *   2. GET /repos/{owner}/{repo}/commits?per_page=100&sha={ref ?? defaultBranch}
 *        -> commits[] via toCommitInfo; head sha = commits[0].sha.
 *        409 or [] -> JudgeReadyError('empty-repo').
 *   3. Cache check: getCachedSnapshot(owner, repo, headSha). Hit -> onProgress({stage:'done', fromCache:true}) and return.
 *   4. GET /repos/{owner}/{repo}/git/trees/{headSha}?recursive=1
 *        -> tree (drop type 'commit'), truncated flag; cap at MAX_TREE_ENTRIES (set truncated.tree).
 *   5. selectKeyFiles(tree, {max: MAX_FILES, maxBytes: MAX_FILE_BYTES}) then fetch each from
 *        `${GITHUB_RAW}/{owner}/{repo}/{headSha}/{encodeURI(path)}` with FETCH_CONCURRENCY workers,
 *        WITHOUT auth header. Stop adding once MAX_TOTAL_BYTES is reached (remaining -> skippedFiles 'budget-exceeded').
 *        Content containing a NUL char in first 8000 chars -> 'binary'. Non-2xx -> 'fetch-failed' (do not abort scan).
 *        Emit onProgress({stage:'fetching-files', filesFetched, filesTotal}) after each file.
 *   6. languages = guessLanguages(tree). putCachedSnapshot(snapshot). Return.
 * Total: 3 API requests on a cold scan, 2 on a cache hit. apiRequestsUsed must reflect this.
 *
 * Errors (always JudgeReadyError):
 *   - 403/429 with `x-ratelimit-remaining: 0` -> 'rate-limited' with resetAt from `x-ratelimit-reset` (epoch s -> ISO).
 *   - 403 with "secondary rate limit" in body -> 'rate-limited'.
 *   - 401 and a token was given -> 'bad-token'.
 *   - fetch() rejection -> 'network'; AbortError -> 'aborted'; other non-2xx -> 'github-error' with status.
 *   - Each request has FETCH_TIMEOUT_MS via AbortSignal.any([signal, AbortSignal.timeout(ms)]) (timeout -> 'network').
 * rateLimit is read from the LAST api.github.com response headers (x-ratelimit-limit/remaining/reset).
 *
 * TODO(sonnet): implement. Unit-test with an injected fetchImpl (see fetchSnapshot.test.ts). No real network in tests.
 */
export async function fetchSnapshot(ref: RepoRef, opts: FetchSnapshotOptions = {}): Promise<FetchSnapshotResult> {
  return notImplemented(`fetchSnapshot(${ref.owner}/${ref.repo})${opts.token ? ' (token)' : ''}`);
}

/** Parse x-ratelimit-* headers; null if absent. TODO(sonnet): implement. */
export function readRateLimit(headers: Headers): RateLimitInfo | null {
  return notImplemented(`readRateLimit(${headers.has('x-ratelimit-limit')})`);
}
