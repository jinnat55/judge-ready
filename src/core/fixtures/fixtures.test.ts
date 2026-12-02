import { describe, expect, it } from 'vitest';
import { loadFixture } from './loadFixture';
import type { FixtureId } from '../types';

describe('fixtures (data, runs now)', () => {
  it.each<FixtureId>(['sample-weak', 'sample-strong'])('%s is a valid v1 snapshot', (id) => {
    const s = loadFixture(id);
    expect(s.schemaVersion).toBe(1);
    expect(s.source).toBe('fixture');
    expect(s.commits.length).toBeGreaterThan(0);
    expect(s.sha).toBe(s.commits[0]!.sha);
    for (const path of Object.keys(s.files)) {
      expect(s.tree.some((t) => t.path === path && t.type === 'blob'), path).toBe(true);
    }
  });
  it('returns independent copies', () => {
    const a = loadFixture('sample-strong');
    a.files['README.md'] = 'x';
    expect(loadFixture('sample-strong').files['README.md']).not.toBe('x');
  });
});
