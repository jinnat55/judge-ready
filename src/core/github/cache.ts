import type { RepoSnapshot } from '../types';
import { CACHE_MAX_AGE_MS, CACHE_PREFIX } from '../config';

/** Subset of the Web Storage API so tests can inject an in-memory store. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * sessionStorage cache keyed by repo + sha. Contract:
 * - key = `${CACHE_PREFIX}${owner.toLowerCase()}/${repo.toLowerCase()}@${sha}`
 * - value = JSON.stringify({ savedAt: number(ms epoch), snapshot })
 * - get: returns null if missing, unparsable, schemaVersion !== 1, or older than CACHE_MAX_AGE_MS
 *   (and removes stale/corrupt entries). Returned snapshot has source = 'cache'.
 * - put: never throws (QuotaExceededError -> silently skip). NEVER stores tokens (the snapshot type has none).
 * - `store` defaults to globalThis.sessionStorage when available, otherwise a no-op store.
 */
export function getCachedSnapshot(
  owner: string,
  repo: string,
  sha: string,
  store: KeyValueStore = defaultStore(),
  /** Current time in ms (injected for tests); defaults to Date.now(). */
  now: number = Date.now(),
): RepoSnapshot | null {
  const key = cacheKey(owner, repo, sha);
  try {
    const raw = store.getItem(key);
    if (raw === null) return null;
    const parsed = JSON.parse(raw) as { savedAt?: unknown; snapshot?: RepoSnapshot };
    const snap = parsed.snapshot;
    const fresh = typeof parsed.savedAt === 'number' && now - parsed.savedAt <= CACHE_MAX_AGE_MS && now - parsed.savedAt >= -60_000;
    if (!snap || snap.schemaVersion !== 1 || snap.sha !== sha || !fresh) {
      store.removeItem(key);
      return null;
    }
    return { ...snap, source: 'cache' };
  } catch {
    try {
      store.removeItem(key);
    } catch {
      /* ignore */
    }
    return null;
  }
}

export function putCachedSnapshot(snapshot: RepoSnapshot, store: KeyValueStore = defaultStore(), now: number = Date.now()): void {
  try {
    store.setItem(cacheKey(snapshot.repo.owner, snapshot.repo.repo, snapshot.sha), JSON.stringify({ savedAt: now, snapshot }));
  } catch {
    /* QuotaExceededError, storage disabled, ...: caching is best-effort */
  }
}

function cacheKey(owner: string, repo: string, sha: string): string {
  return `${CACHE_PREFIX}${owner.toLowerCase()}/${repo.toLowerCase()}@${sha}`;
}

const NOOP_STORE: KeyValueStore = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };

function defaultStore(): KeyValueStore {
  try {
    const s = (globalThis as { sessionStorage?: KeyValueStore }).sessionStorage;
    return s ?? NOOP_STORE;
  } catch {
    return NOOP_STORE; // accessing sessionStorage can throw (privacy modes)
  }
}

/** In-memory KeyValueStore for tests and for environments without sessionStorage. FINAL. */
export function createMemoryStore(): KeyValueStore {
  const m = new Map<string, string>();
  return {
    getItem: (k) => (m.has(k) ? (m.get(k) as string) : null),
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
  };
}
