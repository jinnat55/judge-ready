import type { RepoSnapshot } from '../types';
import { CACHE_MAX_AGE_MS, CACHE_PREFIX } from '../config';

/** Subset of the Web Storage API so tests can inject a store. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * Snapshot cache keyed by repo + sha, so "Check again" costs 2 API requests instead of 3.
 *
 * PRIVACY: the default store is an in-memory Map that lives only in this browser tab's JavaScript memory.
 * Nothing is written to session storage, local storage, cookies or IndexedDB, so file contents never touch disk and are
 * gone when the tab is closed or reloaded. `clearSnapshotCache()` empties it at once (the "Clear cache" button).
 *
 * - key = `${CACHE_PREFIX}${owner.toLowerCase()}/${repo.toLowerCase()}@${sha}`
 * - value = JSON.stringify({ savedAt: number(ms epoch), snapshot })
 * - get: null if missing, unparsable, schemaVersion !== 1, or older than CACHE_MAX_AGE_MS (stale/corrupt entries are
 *   removed). Returned snapshot has source = 'cache'.
 * - put: never throws. NEVER stores tokens (the snapshot type has none).
 */
export function getCachedSnapshot(
  owner: string,
  repo: string,
  sha: string,
  store: KeyValueStore = MEMORY_STORE,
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

export function putCachedSnapshot(snapshot: RepoSnapshot, store: KeyValueStore = MEMORY_STORE, now: number = Date.now()): void {
  try {
    store.setItem(cacheKey(snapshot.repo.owner, snapshot.repo.repo, snapshot.sha), JSON.stringify({ savedAt: now, snapshot }));
  } catch {
    /* caching is best-effort */
  }
}

function cacheKey(owner: string, repo: string, sha: string): string {
  return `${CACHE_PREFIX}${owner.toLowerCase()}/${repo.toLowerCase()}@${sha}`;
}

/** In-memory KeyValueStore (also used by tests). */
export function createMemoryStore(): KeyValueStore & { clear(): void; size(): number } {
  const m = new Map<string, string>();
  return {
    getItem: (k) => (m.has(k) ? (m.get(k) as string) : null),
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
    size: () => m.size,
  };
}

/** The app's only cache: tab memory, never persisted. */
const MEMORY_STORE = createMemoryStore();

/** Number of repository snapshots currently held in memory. */
export function cachedSnapshotCount(): number {
  return MEMORY_STORE.size();
}

/**
 * Empty the in-memory cache, and remove any entry an older build of Judge-Ready may have left in sessionStorage.
 * Returns the number of entries removed. Never throws.
 */
export function clearSnapshotCache(): number {
  let removed = MEMORY_STORE.size();
  MEMORY_STORE.clear();
  removed += purgeLegacySessionEntries();
  return removed;
}

/** Older builds cached raw snapshots in sessionStorage; delete those keys. */
export function purgeLegacySessionEntries(): number {
  try {
    const s = (globalThis as { sessionStorage?: Storage }).sessionStorage;
    if (!s || typeof s.length !== 'number' || typeof s.key !== 'function') return 0;
    const keys: string[] = [];
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i);
      if (k && k.startsWith('jr:snapshot:')) keys.push(k);
    }
    keys.forEach((k) => s.removeItem(k));
    return keys.length;
  } catch {
    return 0; // storage access can throw in privacy modes
  }
}
