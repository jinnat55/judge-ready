import type { CommitInfo, RateLimitInfo, RepoRef, RepoSnapshot, ScanProgress, SkippedFile, TreeEntry } from '../types';
import {
  COMMITS_PER_PAGE, FETCH_CONCURRENCY, FETCH_TIMEOUT_MS, GITHUB_API, GITHUB_RAW, MAX_FILES, MAX_FILE_BYTES, MAX_TOTAL_BYTES, MAX_TREE_ENTRIES,
} from '../config';
import { JudgeReadyError } from '../errors';
import { getCachedSnapshot, putCachedSnapshot } from './cache';
import { toCommitInfo, type GitHubCommitJson } from './commitParse';
import { guessLanguages } from './languages';
import { selectKeyFiles } from './selectKeyFiles';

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
 */
export async function fetchSnapshot(ref: RepoRef, opts: FetchSnapshotOptions = {}): Promise<FetchSnapshotResult> {
  const fetchImpl = opts.fetchImpl ?? ((...args: Parameters<typeof fetch>) => globalThis.fetch(...args));
  const emit = (p: ScanProgress): void => opts.onProgress?.(p);
  let apiRequests = 0;
  let lastHeaders: Headers | null = null;

  /** One fetch with timeout + caller abort. Rejections become JudgeReadyError('network' | 'aborted'). */
  const timedFetch = async (url: string, init: RequestInit): Promise<Response> => {
    if (opts.signal?.aborted) throw new JudgeReadyError('aborted', 'The scan was cancelled.');
    const ctrl = new AbortController();
    let timedOut = false;
    const onAbort = (): void => ctrl.abort();
    opts.signal?.addEventListener('abort', onAbort, { once: true });
    const timer = setTimeout(() => {
      timedOut = true;
      ctrl.abort();
    }, FETCH_TIMEOUT_MS);
    try {
      return await fetchImpl(url, { ...init, signal: ctrl.signal });
    } catch (e) {
      if (opts.signal?.aborted) throw new JudgeReadyError('aborted', 'The scan was cancelled.', { cause: e });
      if (timedOut) throw new JudgeReadyError('network', 'GitHub did not answer in time.', { cause: e });
      throw new JudgeReadyError('network', 'Could not reach GitHub. Check your connection.', { cause: e });
    } finally {
      clearTimeout(timer);
      opts.signal?.removeEventListener('abort', onAbort);
    }
  };

  const apiHeaders: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
  };

  /** GET on api.github.com. Throws mapped errors for non-2xx unless `allow` lists the status. */
  const api = async (path: string, allow: number[] = []): Promise<Response> => {
    apiRequests++;
    const res = await timedFetch(`${GITHUB_API}${path}`, { headers: apiHeaders });
    lastHeaders = res.headers;
    if (res.ok || allow.includes(res.status)) return res;
    throw await mapApiError(res, Boolean(opts.token));
  };

  const readJson = async <T>(res: Response): Promise<T> => {
    try {
      return (await res.json()) as T;
    } catch (e) {
      throw new JudgeReadyError('github-error', 'GitHub sent a response that could not be read.', { status: res.status, cause: e });
    }
  };

  try {
    // 1. metadata
    emit({ stage: 'fetching-metadata' });
    const repoPath = `/repos/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}`;
    const metaRes = await api(repoPath, [404]);
    if (metaRes.status === 404) {
      throw new JudgeReadyError('not-found-or-private', `${ref.owner}/${ref.repo} was not found or is private.`, { status: 404 });
    }
    const meta = await readJson<{
      name?: string;
      owner?: { login?: string };
      default_branch?: string;
      description?: string | null;
      homepage?: string | null;
      license?: { spdx_id?: string | null } | null;
      topics?: string[];
      private?: boolean;
    }>(metaRes);
    if (meta.private === true) {
      throw new JudgeReadyError('not-found-or-private', `${ref.owner}/${ref.repo} is private.`, { status: 404 });
    }
    const owner = meta.owner?.login ?? ref.owner;
    const repo = meta.name ?? ref.repo;
    const defaultBranch = meta.default_branch ?? 'main';
    const canonicalPath = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
    const metaFields = {
      defaultBranch,
      description: meta.description ?? null,
      homepage: meta.homepage && meta.homepage.trim() !== '' ? meta.homepage : null,
      githubLicenseSpdx: meta.license?.spdx_id ?? null,
      topics: Array.isArray(meta.topics) ? meta.topics : [],
    };
    const repoRef: RepoRef = { owner, repo, ...(ref.ref ? { ref: ref.ref } : {}), ...(ref.subPath ? { subPath: ref.subPath } : {}) };

    // 2. commits
    emit({ stage: 'fetching-commits' });
    const branch = ref.ref ?? defaultBranch;
    const commitsRes = await api(`${canonicalPath}/commits?per_page=${COMMITS_PER_PAGE}&sha=${encodeURIComponent(branch)}`, [404, 409]);
    if (commitsRes.status === 409) throw new JudgeReadyError('empty-repo', 'This repository has no commits.', { status: 409 });
    if (commitsRes.status === 404) {
      throw new JudgeReadyError('github-error', `The branch, tag or commit "${branch}" was not found in ${owner}/${repo}.`, { status: 404 });
    }
    const rawCommits = await readJson<GitHubCommitJson[]>(commitsRes);
    if (!Array.isArray(rawCommits) || rawCommits.length === 0) throw new JudgeReadyError('empty-repo', 'This repository has no commits.', { status: 409 });
    const commits: CommitInfo[] = rawCommits.map(toCommitInfo);
    const sha = (commits[0] as CommitInfo).sha;
    const commitsTruncated = rawCommits.length >= COMMITS_PER_PAGE;

    // 3. cache
    if (!opts.bypassCache) {
      const cached = getCachedSnapshot(owner, repo, sha);
      if (cached) {
        emit({ stage: 'done', fromCache: true });
        const snapshot: RepoSnapshot = {
          ...cached,
          ...metaFields,
          repo: repoRef,
          commits,
          source: 'cache',
          truncated: { ...cached.truncated, commits: commitsTruncated },
          apiRequestsUsed: apiRequests,
        };
        return { snapshot, rateLimit: readRateLimit(lastHeaders) };
      }
    }

    // 4. tree
    emit({ stage: 'fetching-tree' });
    const treeRes = await api(`${canonicalPath}/git/trees/${encodeURIComponent(sha)}?recursive=1`);
    const treeJson = await readJson<{ tree?: Array<{ path: string; type: string; size?: number }>; truncated?: boolean }>(treeRes);
    let tree: TreeEntry[] = (treeJson.tree ?? [])
      .filter((e) => (e.type === 'blob' || e.type === 'tree') && typeof e.path === 'string')
      .map((e) => (e.type === 'blob' ? { path: e.path, type: 'blob' as const, size: e.size } : { path: e.path, type: 'tree' as const }));
    let treeTruncated = treeJson.truncated === true;
    if (tree.length > MAX_TREE_ENTRIES) {
      treeTruncated = true;
      // keep shallow entries first so root files survive the cap
      tree = tree
        .map((e, i) => ({ e, i, d: e.path.split('/').length }))
        .sort((a, b) => a.d - b.d || a.i - b.i)
        .slice(0, MAX_TREE_ENTRIES)
        .sort((a, b) => a.i - b.i)
        .map((x) => x.e);
    }

    // 5. key files (raw host, never authenticated)
    const selection = selectKeyFiles(tree, { max: MAX_FILES, maxBytes: MAX_FILE_BYTES });
    const sizeOf = new Map(tree.map((e) => [e.path, e.size ?? 0]));
    const skipped: SkippedFile[] = [];
    const toFetch: string[] = [];
    let planned = 0;
    for (const path of selection.paths) {
      const size = sizeOf.get(path) ?? 0;
      if (planned + size > MAX_TOTAL_BYTES) skipped.push({ path, reason: 'budget-exceeded' });
      else {
        planned += size;
        toFetch.push(path);
      }
    }
    const results = new Map<string, string>();
    let done = 0;
    emit({ stage: 'fetching-files', filesFetched: 0, filesTotal: toFetch.length });
    let next = 0;
    let fatal: unknown = null;
    const worker = async (): Promise<void> => {
      while (fatal === null) {
        const idx = next++;
        if (idx >= toFetch.length) return;
        const path = toFetch[idx] as string;
        try {
          const url = `${GITHUB_RAW}/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${sha}/${path.split('/').map(encodeURIComponent).join('/')}`;
          const res = await timedFetch(url, { headers: {} }); // deliberately no Authorization header
          if (!res.ok) skipped.push({ path, reason: 'fetch-failed' });
          else {
            const text = await res.text();
            if (text.slice(0, 8000).includes('\u0000')) skipped.push({ path, reason: 'binary' });
            else if (text.length > MAX_FILE_BYTES) skipped.push({ path, reason: 'too-large' });
            else results.set(path, text);
          }
        } catch (e) {
          if (e instanceof JudgeReadyError && e.code === 'aborted') {
            fatal = e;
            return;
          }
          skipped.push({ path, reason: 'fetch-failed' });
        }
        done++;
        emit({ stage: 'fetching-files', filesFetched: done, filesTotal: toFetch.length });
      }
    };
    await Promise.all(Array.from({ length: Math.min(FETCH_CONCURRENCY, toFetch.length) }, () => worker()));
    if (fatal !== null) throw fatal;

    // apply the byte budget on real sizes, in priority order (deterministic)
    const files: Record<string, string> = {};
    let total = 0;
    for (const path of toFetch) {
      const text = results.get(path);
      if (text === undefined) continue;
      if (total + text.length > MAX_TOTAL_BYTES) {
        skipped.push({ path, reason: 'budget-exceeded' });
        continue;
      }
      total += text.length;
      files[path] = text;
    }
    const order = new Map(selection.paths.map((p, i) => [p, i]));
    skipped.sort((a, b) => (order.get(a.path) ?? 0) - (order.get(b.path) ?? 0));

    // 6. assemble + cache
    const snapshot: RepoSnapshot = {
      schemaVersion: 1,
      repo: repoRef,
      ...metaFields,
      sha,
      tree,
      files,
      skippedFiles: skipped,
      commits,
      languages: guessLanguages(tree),
      fetchedAt: new Date().toISOString(),
      source: 'github',
      truncated: {
        tree: treeTruncated,
        files: selection.truncated || skipped.some((x) => x.reason === 'budget-exceeded'),
        commits: commitsTruncated,
      },
      apiRequestsUsed: apiRequests,
    };
    putCachedSnapshot(snapshot);
    return { snapshot, rateLimit: readRateLimit(lastHeaders) };
  } catch (e) {
    if (e instanceof JudgeReadyError) throw e;
    throw new JudgeReadyError('github-error', e instanceof Error ? e.message : 'Unexpected error while reading the repository.', { cause: e });
  }
}

async function mapApiError(res: Response, hadToken: boolean): Promise<JudgeReadyError> {
  const status = res.status;
  if (status === 401) {
    return hadToken
      ? new JudgeReadyError('bad-token', 'GitHub rejected the token.', { status })
      : new JudgeReadyError('github-error', 'GitHub refused the request (401).', { status });
  }
  if (status === 403 || status === 429) {
    let body = '';
    try {
      body = await res.text();
    } catch {
      /* ignore */
    }
    const remaining = res.headers.get('x-ratelimit-remaining');
    if (remaining === '0' || status === 429 || /rate limit/i.test(body)) {
      return new JudgeReadyError('rate-limited', 'GitHub rate limit reached.', { status, resetAt: resetAtFrom(res.headers) });
    }
    return new JudgeReadyError('github-error', `GitHub refused the request (${status}).`, { status });
  }
  if (status === 404) return new JudgeReadyError('github-error', 'GitHub could not find that resource (404).', { status });
  return new JudgeReadyError('github-error', `GitHub returned an error (${status}).`, { status });
}

function resetAtFrom(headers: Headers): string | undefined {
  const reset = Number(headers.get('x-ratelimit-reset'));
  if (Number.isFinite(reset) && reset > 0) return new Date(reset * 1000).toISOString();
  const retry = Number(headers.get('retry-after'));
  if (Number.isFinite(retry) && retry > 0) return new Date(Date.now() + retry * 1000).toISOString();
  return undefined;
}

/** Parse x-ratelimit-* headers; null if absent. */
export function readRateLimit(headers: Headers | null): RateLimitInfo | null {
  if (!headers) return null;
  const limit = Number(headers.get('x-ratelimit-limit'));
  const remaining = Number(headers.get('x-ratelimit-remaining'));
  const reset = Number(headers.get('x-ratelimit-reset'));
  if (!headers.has('x-ratelimit-limit') || !headers.has('x-ratelimit-remaining') || !headers.has('x-ratelimit-reset')) return null;
  if (![limit, remaining, reset].every(Number.isFinite)) return null;
  return { limit, remaining, resetAt: new Date(reset * 1000).toISOString() };
}
