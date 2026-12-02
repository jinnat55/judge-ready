import { describe, expect, it } from 'vitest';
import { createMemoryStore, getCachedSnapshot, putCachedSnapshot } from './cache';
import { loadFixture } from '../fixtures/loadFixture';
import { CACHE_MAX_AGE_MS } from '../config';

describe('snapshot cache', () => {
  it.skip('round-trips by owner/repo@sha (case-insensitive owner/repo) and marks source=cache', () => {
    const store = createMemoryStore();
    const snap = loadFixture('sample-strong');
    putCachedSnapshot(snap, store, 1000);
    const got = getCachedSnapshot(snap.repo.owner.toUpperCase(), snap.repo.repo, snap.sha, store, 2000);
    expect(got?.sha).toBe(snap.sha);
    expect(got?.source).toBe('cache');
  });
  it.skip('expires entries older than CACHE_MAX_AGE_MS', () => {
    const store = createMemoryStore();
    const snap = loadFixture('sample-strong');
    putCachedSnapshot(snap, store, 0);
    expect(getCachedSnapshot(snap.repo.owner, snap.repo.repo, snap.sha, store, CACHE_MAX_AGE_MS + 1)).toBeNull();
  });
  it.skip('ignores corrupt entries without throwing', () => {
    const store = createMemoryStore();
    store.setItem('jr:snapshot:v1:a/b@x', '{nope');
    expect(getCachedSnapshot('a', 'b', 'x', store, 0)).toBeNull();
  });
});
