import { describe, expect, it } from 'vitest';
import { checkPublicRepo } from './publicRepo';
import { makeCtx, makeRule, makeSnapshot } from '../testing/makeSnapshot';

describe('checkPublicRepo', () => {
  it.skip('pass for github and fixture sources', () => {
    expect(checkPublicRepo(makeCtx(makeSnapshot({}), {}, makeRule('publicRepo'))).status).toBe('pass');
    const f = checkPublicRepo(makeCtx(makeSnapshot({}, { source: 'fixture' }), {}, makeRule('publicRepo')));
    expect(f.status).toBe('pass');
    expect(f.message).toMatch(/sample/i);
  });
});
