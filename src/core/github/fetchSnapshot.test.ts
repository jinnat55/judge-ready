import { beforeEach, describe, expect, it } from 'vitest';
import { fetchSnapshot, readRateLimit } from './fetchSnapshot';
import { JudgeReadyError } from '../errors';
import { MAX_TOTAL_BYTES } from '../config';
import { cachedSnapshotCount, clearSnapshotCache } from './cache';

/** A tiny fake of api.github.com + raw.githubusercontent.com. No real network. */
interface Fake {
  calls: Array<{ url: string; auth: string | null }>;
  fetchImpl: typeof fetch;
}

interface FakeOptions {
  meta?: Record<string, unknown> | number;
  commits?: unknown[] | number;
  tree?: { tree: Array<{ path: string; type: string; size?: number }>; truncated?: boolean } | number;
  raw?: Record<string, string | number>;
  headers?: Record<string, string>;
  hang?: boolean;
}

const SHA = 'a'.repeat(40);
const commit = (sha = SHA) => ({
  sha,
  commit: { message: 'init\n\nCo-Authored-By: Claude <noreply@anthropic.com>', author: { name: 'n', email: 'e', date: '2026-11-21T00:00:00Z' }, committer: { date: '2026-11-21T00:00:00Z' } },
  author: { login: 'dev', type: 'User' },
});

function makeFake(o: FakeOptions = {}): Fake {
  const calls: Fake['calls'] = [];
  const hdr = { 'x-ratelimit-limit': '60', 'x-ratelimit-remaining': '57', 'x-ratelimit-reset': '1800000000', ...o.headers };
  const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...hdr, ...extra } });
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const auth = new Headers(init?.headers).get('authorization');
    calls.push({ url, auth });
    if (o.hang) {
      return new Promise<Response>((_res, rej) => init?.signal?.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError'))));
    }
    if (url.startsWith('https://raw.githubusercontent.com/')) {
      const path = decodeURIComponent(url.split(`/${SHA}/`)[1] ?? '');
      const v = o.raw?.[path];
      if (typeof v === 'string') return new Response(v, { status: 200 });
      return new Response('nope', { status: typeof v === 'number' ? v : 404 });
    }
    if (/\/commits\?/.test(url)) {
      if (typeof o.commits === 'number') return json({ message: 'x' }, o.commits);
      return json(o.commits ?? [commit()]);
    }
    if (/\/git\/trees\//.test(url)) {
      if (typeof o.tree === 'number') return json({ message: 'x' }, o.tree);
      return json(o.tree ?? { tree: [{ path: 'README.md', type: 'blob', size: 10 }, { path: 'src', type: 'tree' }, { path: 'src/main.ts', type: 'blob', size: 5 }], truncated: false });
    }
    if (/\/repos\/[^/]+\/[^/]+$/.test(url)) {
      if (typeof o.meta === 'number') return json({ message: 'Not Found' }, o.meta);
      return json({ name: 'Repo', owner: { login: 'Owner' }, default_branch: 'main', description: 'd', homepage: '', license: { spdx_id: 'MIT' }, topics: ['a'], private: false, ...(o.meta ?? {}) });
    }
    return new Response('?', { status: 500 });
  }) as typeof fetch;
  return { calls, fetchImpl };
}

const REF = { owner: 'owner', repo: 'repo' };
const apiCalls = (f: Fake) => f.calls.filter((c) => c.url.startsWith('https://api.github.com/'));
const rawCalls = (f: Fake) => f.calls.filter((c) => c.url.startsWith('https://raw.githubusercontent.com/'));
const RAW = { 'README.md': '# Hi', 'src/main.ts': 'console.log(1)' };

beforeEach(() => {
  // the cache is tab memory; make sure tests never see each other's entries
  (globalThis as { sessionStorage?: unknown }).sessionStorage = undefined;
  clearSnapshotCache();
});

async function expectCode(p: Promise<unknown>, code: string): Promise<JudgeReadyError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(JudgeReadyError);
    expect((e as JudgeReadyError).code).toBe(code);
    return e as JudgeReadyError;
  }
  throw new Error(`expected rejection with ${code}`);
}

function installMemorySession(): Map<string, string> {
  const m = new Map<string, string>();
  (globalThis as { sessionStorage?: unknown }).sessionStorage = {
    getItem: (k: string) => (m.has(k) ? (m.get(k) as string) : null),
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
  return m;
}

describe('fetchSnapshot', () => {
  it('makes exactly 3 api.github.com requests on a cold scan (repo, commits, tree) and reports apiRequestsUsed=3', async () => {
    const f = makeFake({ raw: RAW });
    const { snapshot, rateLimit } = await fetchSnapshot(REF, { fetchImpl: f.fetchImpl, bypassCache: true });
    expect(apiCalls(f)).toHaveLength(3);
    expect(apiCalls(f)[0]?.url).toBe('https://api.github.com/repos/owner/repo');
    expect(apiCalls(f)[1]?.url).toBe('https://api.github.com/repos/Owner/Repo/commits?per_page=100&sha=main');
    expect(apiCalls(f)[2]?.url).toBe(`https://api.github.com/repos/Owner/Repo/git/trees/${SHA}?recursive=1`);
    expect(snapshot.apiRequestsUsed).toBe(3);
    expect(snapshot.source).toBe('github');
    expect(snapshot.repo).toEqual({ owner: 'Owner', repo: 'Repo' });
    expect(snapshot.homepage).toBeNull();
    expect(snapshot.githubLicenseSpdx).toBe('MIT');
    expect(Object.keys(snapshot.files)).toEqual(['README.md', 'src/main.ts']);
    expect(snapshot.commits[0]?.trailers[0]?.key).toBe('Co-Authored-By');
    expect(snapshot.languages).toEqual({ TypeScript: 1 });
    expect(rateLimit).toEqual({ limit: 60, remaining: 57, resetAt: new Date(1800000000 * 1000).toISOString() });
  });

  it('makes 2 api requests and returns source="cache" when the head sha is cached', async () => {
    const session = installMemorySession();
    const f1 = makeFake({ raw: RAW });
    await fetchSnapshot(REF, { fetchImpl: f1.fetchImpl });
    const f2 = makeFake({ raw: RAW });
    const events: string[] = [];
    const { snapshot } = await fetchSnapshot(REF, { fetchImpl: f2.fetchImpl, onProgress: (p) => events.push(`${p.stage}:${p.fromCache ?? ''}`) });
    expect(apiCalls(f2)).toHaveLength(2);
    expect(rawCalls(f2)).toHaveLength(0);
    expect(snapshot.source).toBe('cache');
    expect(snapshot.apiRequestsUsed).toBe(2);
    expect(events).toContain('done:true');
    // privacy: the cache is tab memory only; nothing (no file text) is written to sessionStorage
    expect(session.size).toBe(0);
    expect(cachedSnapshotCount()).toBe(1);
    expect(clearSnapshotCache()).toBe(1);
    expect(cachedSnapshotCount()).toBe(0);
  });

  it('clearSnapshotCache also removes entries left in sessionStorage by older builds', () => {
    const m = new Map<string, string>([['jr:snapshot:v1:a/b@x', '{}'], ['other', '1']]);
    (globalThis as { sessionStorage?: unknown }).sessionStorage = {
      get length() { return m.size; },
      key: (i: number) => [...m.keys()][i] ?? null,
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
      removeItem: (k: string) => void m.delete(k),
    };
    expect(clearSnapshotCache()).toBe(1);
    expect([...m.keys()]).toEqual(['other']);
  });

  it('never sends the Authorization header to raw.githubusercontent.com (and sends it to the API)', async () => {
    const f = makeFake({ raw: RAW });
    await fetchSnapshot(REF, { fetchImpl: f.fetchImpl, token: 'ghp_FAKE', bypassCache: true });
    expect(apiCalls(f).every((c) => c.auth === 'Bearer ghp_FAKE')).toBe(true);
    expect(rawCalls(f).length).toBeGreaterThan(0);
    expect(rawCalls(f).every((c) => c.auth === null)).toBe(true);
  });

  it('maps 404 on repo metadata to not-found-or-private (and private repos too)', async () => {
    await expectCode(fetchSnapshot(REF, { fetchImpl: makeFake({ meta: 404 }).fetchImpl, bypassCache: true }), 'not-found-or-private');
    await expectCode(fetchSnapshot(REF, { fetchImpl: makeFake({ meta: { private: true } }).fetchImpl, bypassCache: true }), 'not-found-or-private');
  });

  it('maps 403 + x-ratelimit-remaining: 0 to rate-limited with ISO resetAt', async () => {
    const f = makeFake({ meta: 403, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1800000000' } });
    const e = await expectCode(fetchSnapshot(REF, { fetchImpl: f.fetchImpl, bypassCache: true }), 'rate-limited');
    expect(e.resetAt).toBe('2027-01-15T08:00:00.000Z');
  });

  it('maps 403 with a secondary rate limit body to rate-limited', async () => {
    const fetchImpl = (async () => new Response('You have exceeded a secondary rate limit', { status: 403 })) as typeof fetch;
    await expectCode(fetchSnapshot(REF, { fetchImpl, bypassCache: true }), 'rate-limited');
  });

  it('maps 401 with token to bad-token', async () => {
    await expectCode(fetchSnapshot(REF, { fetchImpl: makeFake({ meta: 401 }).fetchImpl, token: 'x', bypassCache: true }), 'bad-token');
  });

  it('maps 409 on commits to empty-repo (and an empty list too)', async () => {
    await expectCode(fetchSnapshot(REF, { fetchImpl: makeFake({ commits: 409 }).fetchImpl, bypassCache: true }), 'empty-repo');
    await expectCode(fetchSnapshot(REF, { fetchImpl: makeFake({ commits: [] }).fetchImpl, bypassCache: true }), 'empty-repo');
  });

  it('maps other failures: 500 -> github-error with status, rejection -> network', async () => {
    const e = await expectCode(fetchSnapshot(REF, { fetchImpl: makeFake({ meta: 500 }).fetchImpl, bypassCache: true }), 'github-error');
    expect(e.status).toBe(500);
    const down = (async () => { throw new TypeError('Failed to fetch'); }) as typeof fetch;
    await expectCode(fetchSnapshot(REF, { fetchImpl: down, bypassCache: true }), 'network');
  });

  it('marks a 404 raw file as skippedFiles fetch-failed without failing the scan', async () => {
    const f = makeFake({ raw: { 'README.md': '# Hi' } });
    const { snapshot } = await fetchSnapshot(REF, { fetchImpl: f.fetchImpl, bypassCache: true });
    expect(Object.keys(snapshot.files)).toEqual(['README.md']);
    expect(snapshot.skippedFiles).toEqual([{ path: 'src/main.ts', reason: 'fetch-failed' }]);
  });

  it('marks files with NUL bytes as binary', async () => {
    const f = makeFake({ raw: { 'README.md': '# Hi', 'src/main.ts': 'a\u0000b' } });
    const { snapshot } = await fetchSnapshot(REF, { fetchImpl: f.fetchImpl, bypassCache: true });
    expect(snapshot.skippedFiles).toEqual([{ path: 'src/main.ts', reason: 'binary' }]);
  });

  it('sets truncated.tree when GitHub returns truncated: true', async () => {
    const f = makeFake({ raw: RAW, tree: { tree: [{ path: 'README.md', type: 'blob', size: 10 }], truncated: true } });
    const { snapshot } = await fetchSnapshot(REF, { fetchImpl: f.fetchImpl, bypassCache: true });
    expect(snapshot.truncated.tree).toBe(true);
  });

  it('sets truncated.commits when exactly 100 commits come back', async () => {
    const f = makeFake({ raw: RAW, commits: Array.from({ length: 100 }, (_, i) => commit(i === 0 ? SHA : `${i}`.padStart(40, '0'))) });
    const { snapshot } = await fetchSnapshot(REF, { fetchImpl: f.fetchImpl, bypassCache: true });
    expect(snapshot.truncated.commits).toBe(true);
    expect(snapshot.commits).toHaveLength(100);
  });

  it('stops at MAX_TOTAL_BYTES and records budget-exceeded', async () => {
    const size = 190_000; // under MAX_FILE_BYTES; the 8th file would push the total past MAX_TOTAL_BYTES
    expect(size * 8).toBeGreaterThan(MAX_TOTAL_BYTES);
    expect(size * 7).toBeLessThanOrEqual(MAX_TOTAL_BYTES);
    const names = Array.from({ length: 9 }, (_, i) => `src/a${i}.ts`);
    const f = makeFake({
      tree: { tree: names.map((path) => ({ path, type: 'blob', size })) },
      raw: Object.fromEntries(names.map((n) => [n, 'x'.repeat(size)])),
    });
    const { snapshot } = await fetchSnapshot(REF, { fetchImpl: f.fetchImpl, bypassCache: true });
    expect(Object.keys(snapshot.files)).toEqual(names.slice(0, 7));
    expect(snapshot.skippedFiles).toEqual(names.slice(7).map((path) => ({ path, reason: 'budget-exceeded' })));
    expect(snapshot.truncated.files).toBe(true);
    expect(rawCalls(f)).toHaveLength(7);
  });

  it('reads at most 25 files and flags truncated.files', async () => {
    const paths = Array.from({ length: 40 }, (_, i) => `src/f${String(i).padStart(2, '0')}.ts`);
    const f = makeFake({ tree: { tree: paths.map((path) => ({ path, type: 'blob', size: 3 })) }, raw: Object.fromEntries(paths.map((p) => [p, 'x'])) });
    const { snapshot } = await fetchSnapshot(REF, { fetchImpl: f.fetchImpl, bypassCache: true });
    expect(Object.keys(snapshot.files)).toHaveLength(25);
    expect(snapshot.truncated.files).toBe(true);
  });

  it('honours a branch ref for commits', async () => {
    const f = makeFake({ raw: RAW });
    await fetchSnapshot({ ...REF, ref: 'dev' }, { fetchImpl: f.fetchImpl, bypassCache: true });
    expect(apiCalls(f)[1]?.url).toContain('sha=dev');
  });

  it('rejects with aborted when the AbortSignal fires', async () => {
    const f = makeFake({ hang: true });
    const ctrl = new AbortController();
    const p = fetchSnapshot(REF, { fetchImpl: f.fetchImpl, signal: ctrl.signal, bypassCache: true });
    ctrl.abort();
    await expectCode(p, 'aborted');
    await expectCode(fetchSnapshot(REF, { fetchImpl: f.fetchImpl, signal: ctrl.signal }), 'aborted');
  });

  it('reports progress stages in order', async () => {
    const f = makeFake({ raw: RAW });
    const stages: string[] = [];
    await fetchSnapshot(REF, { fetchImpl: f.fetchImpl, bypassCache: true, onProgress: (p) => { if (stages.at(-1) !== p.stage) stages.push(p.stage); } });
    expect(stages).toEqual(['fetching-metadata', 'fetching-commits', 'fetching-tree', 'fetching-files']);
  });

  it('never logs the token', async () => {
    const seen: string[] = [];
    const orig = { log: console.log, warn: console.warn, error: console.error };
    console.log = (...a: unknown[]) => void seen.push(a.join(' '));
    console.warn = console.log;
    console.error = console.log;
    try {
      await fetchSnapshot(REF, { fetchImpl: makeFake({ raw: RAW }).fetchImpl, token: 'ghp_SECRETTOKEN', bypassCache: true });
      await fetchSnapshot(REF, { fetchImpl: makeFake({ meta: 401 }).fetchImpl, token: 'ghp_SECRETTOKEN', bypassCache: true }).catch(() => undefined);
    } finally {
      Object.assign(console, orig);
    }
    expect(seen.join('\n')).not.toContain('ghp_SECRETTOKEN');
  });
});

describe('readRateLimit', () => {
  it('parses headers and returns null when absent', () => {
    expect(readRateLimit(new Headers({ 'x-ratelimit-limit': '5000', 'x-ratelimit-remaining': '4999', 'x-ratelimit-reset': '1700000000' }))).toEqual({
      limit: 5000, remaining: 4999, resetAt: '2023-11-14T22:13:20.000Z',
    });
    expect(readRateLimit(new Headers())).toBeNull();
    expect(readRateLimit(null)).toBeNull();
  });
});
