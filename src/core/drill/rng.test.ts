import { describe, expect, it } from 'vitest';
import { createRng, hashString, sample, shuffle } from './rng';

describe('rng (final)', () => {
  it('is deterministic for a seed', () => {
    const a = createRng(hashString('a/b@sha'));
    const b = createRng(hashString('a/b@sha'));
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
  it('shuffle keeps all items and does not mutate', () => {
    const src = [1, 2, 3, 4, 5];
    const out = shuffle(src, createRng(1));
    expect(out.slice().sort()).toEqual(src);
    expect(src).toEqual([1, 2, 3, 4, 5]);
  });
  it('sample returns n distinct items', () => {
    const s = sample(['a', 'b', 'c', 'd'], 3, createRng(7));
    expect(new Set(s).size).toBe(3);
  });
});
