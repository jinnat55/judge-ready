import { describe, expect, it } from 'vitest';
import { ANALYZERS, isAnalyzerId } from './registry';

describe('registry (final, runs now)', () => {
  it('registers 15 analyzers', () => {
    expect(Object.keys(ANALYZERS)).toHaveLength(15);
    expect(isAnalyzerId('secrets')).toBe(true);
    expect(isAnalyzerId('toString')).toBe(false);
  });
});
