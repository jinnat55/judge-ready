import { beforeEach, describe, expect, it } from 'vitest';
import { runCheck } from '../pipeline';
import { diffRuns, formatDelta, isUnchanged, summarizeReport, type RunSummary } from './diff';
import { clearCompareStore, compareKey, getComparison, recordCheck, recordDrill } from './store';
import type { CheckReport, FindingStatus } from '../types';

const summary = (over: Partial<RunSummary> = {}): RunSummary => ({
  sha: 'a'.repeat(40), scannedAt: '2026-12-01T10:00:00Z', readiness: 50, verdict: 'almost',
  rules: { a: 'fail', b: 'pass', c: 'warn', d: 'pass' }, titles: { a: 'A', b: 'B', c: 'C', d: 'D' }, drillScore: null, ...over,
});

describe('diffRuns', () => {
  it('reports readiness change, newly passing and newly failing rules', () => {
    const prev = summary();
    const cur = summary({ sha: 'b'.repeat(40), readiness: 62, rules: { a: 'pass', b: 'unknown', c: 'warn', d: 'fail' } });
    const d = diffRuns(prev, cur);
    expect(d.readinessDelta).toBe(12);
    expect(d.newlyPassing.map((c) => c.ruleId)).toEqual(['a']);
    expect(d.newlyFailing.map((c) => [c.ruleId, c.to])).toEqual([['b', 'unknown'], ['d', 'fail']]);
    expect(d.sameCommit).toBe(false);
    expect(d.drillDelta).toBeNull();
  });
  it('unknown is never a pass: unknown -> pass counts as newly passing, pass -> unknown as newly failing', () => {
    const d = diffRuns(summary({ rules: { a: 'unknown' } }), summary({ rules: { a: 'pass' } }));
    expect(d.newlyPassing).toHaveLength(1);
    expect(diffRuns(summary({ rules: { a: 'pass' } }), summary({ rules: { a: 'unknown' } })).newlyFailing).toHaveLength(1);
  });
  it('ignores rules that exist in only one run and handles negative deltas', () => {
    const d = diffRuns(summary({ rules: { a: 'pass' } }), summary({ readiness: 40, rules: { a: 'pass', z: 'fail' } }));
    expect(d.newlyFailing).toEqual([]);
    expect(d.readinessDelta).toBe(-10);
    expect(formatDelta(-10)).toBe('-10');
    expect(formatDelta(3)).toBe('+3');
    expect(formatDelta(0)).toBe('no change');
  });
  it('drill delta needs a score in both runs', () => {
    expect(diffRuns(summary({ drillScore: 60 }), summary({ drillScore: null })).drillDelta).toBeNull();
    expect(diffRuns(summary({ drillScore: 60 }), summary({ drillScore: 80 })).drillDelta).toBe(20);
    expect(diffRuns(summary({ drillScore: 80 }), summary({ drillScore: 70 })).drillDelta).toBe(-10);
  });
  it('isUnchanged', () => {
    expect(isUnchanged(diffRuns(summary(), summary()))).toBe(true);
    expect(isUnchanged(diffRuns(summary(), summary({ readiness: 51 })))).toBe(false);
  });
  it('does not mutate its inputs', () => {
    const a = summary();
    const b = summary({ readiness: 70 });
    const snap = JSON.stringify([a, b]);
    diffRuns(a, b);
    expect(JSON.stringify([a, b])).toBe(snap);
  });
});

describe('compare store (memory only)', () => {
  const run = (id: 'sample-weak' | 'sample-strong'): Promise<CheckReport> =>
    runCheck({ kind: 'fixture', fixtureId: id, packId: 'launchpad-hacks' }, { fixtureDelayMs: 0 });
  beforeEach(() => clearCompareStore());

  it('is null on the first check and populated on the second', async () => {
    const r = await run('sample-weak');
    recordCheck(r);
    expect(getComparison(r)).toBeNull();
    const r2: CheckReport = { ...r, scorecard: { ...r.scorecard, readinessScore: r.scorecard.readinessScore + 10 }, findings: r.findings.map((f, i) => (i === 0 ? { ...f, status: (f.status === 'pass' ? 'fail' : 'pass') as FindingStatus } : f)) };
    recordCheck(r2);
    const d = getComparison(r2);
    expect(d?.readinessDelta).toBe(10);
    expect(d && d.newlyPassing.length + d.newlyFailing.length).toBe(1);
    expect(d?.drillDelta).toBeNull();
  });
  it('tracks a retaken drill across checks', async () => {
    const r = await run('sample-strong');
    recordCheck(r);
    recordDrill(r, 60);
    recordCheck(r);
    expect(getComparison(r)?.drillDelta).toBeNull(); // drill not retaken yet
    recordDrill(r, 80);
    const d = getComparison(r);
    expect(d?.previousDrill).toBe(60);
    expect(d?.drillDelta).toBe(20);
  });
  it('keeps repos and packs separate', async () => {
    const weak = await run('sample-weak');
    const strong = await run('sample-strong');
    recordCheck(weak);
    recordCheck(strong);
    expect(getComparison(weak)).toBeNull();
    expect(getComparison(strong)).toBeNull();
    expect(compareKey(weak)).not.toBe(compareKey(strong));
    const other: CheckReport = { ...weak, input: { ...weak.input, packId: 'generic-devpost' } };
    recordCheck(other);
    expect(getComparison(other)).toBeNull();
  });
  it('summaries contain no repository content', async () => {
    const r = await run('sample-weak');
    expect(JSON.stringify(summarizeReport(r))).not.toContain('q7Rk');
  });
});
