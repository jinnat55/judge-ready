import type { RepoSnapshot } from '../types';
import { notImplemented } from '../errors';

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
 * TODO(sonnet): implement.
 */
export function getCachedSnapshot(
  owner: string,
  repo: string,
  sha: string,
  store?: KeyValueStore,
  /** Current time in ms (injected for tests); defaults to Date.now(). */
  now?: number,
): RepoSnapshot | null {
  return notImplemented(`getCachedSnapshot(${owner}/${repo}@${sha})`);
}

export function putCachedSnapshot(snapshot: RepoSnapshot, store?: KeyValueStore, now?: number): void {
  return notImplemented(`putCachedSnapshot(${snapshot.sha})`);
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
