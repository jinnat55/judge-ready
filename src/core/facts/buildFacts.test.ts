import { describe, expect, it } from 'vitest';
import { buildFacts } from './buildFacts';
import { makePack, makeSnapshot } from '../testing/makeSnapshot';

describe('buildFacts', () => {
  it.skip('never throws on an empty snapshot and reports coverage', () => {
    const f = buildFacts(makeSnapshot({}), makePack());
    expect(f.readmePath).toBeNull();
    expect(f.coverage).toEqual({ filesScanned: 0, textFilesInTree: 0 });
  });
});
