import { describe, expect, it } from 'vitest';
import { buildScoreCard } from './scorecard';
import { emptyFacts } from '../facts/buildFacts';
import { makePack, makeSnapshot } from '../testing/makeSnapshot';
import type { Finding, FindingStatus, Severity } from '../types';

const f = (ruleId: string, severity: Severity, status: FindingStatus): Finding => ({
  ruleId, title: ruleId, severity, status, message: '', evidence: [], description: '', lookedIn: [], fixHint: '', whyItMatters: '', sourceNote: '',
});

describe('buildScoreCard', () => {
  it('weights blockers 3, warnings 1, ignores info and unknown', () => {
    const findings = [f('a', 'blocker', 'pass'), f('b', 'blocker', 'warn'), f('c', 'warning', 'fail'), f('d', 'info', 'fail'), f('e', 'blocker', 'unknown')];
    const sc = buildScoreCard(findings, emptyFacts(), makeSnapshot({}), makePack());
    // (3*1 + 3*0.5 + 1*0) / (3+3+1) = 4.5/7 = 64.28 -> 64
    expect(sc.readinessScore).toBe(64);
    expect(sc.verdict).toBe('almost');
    expect(sc.counts).toEqual({ pass: 1, warn: 1, fail: 2, unknown: 1 });
    expect(sc.blockerFails).toBe(0);
    expect(sc.topFixes.map((x) => x.ruleId)).toEqual(['c', 'b', 'd']);
    expect(sc.judgeView.map((j) => j.id)).toEqual(['find-demo', 'run-it', 'understand-problem', 'see-disclosures']);
    expect(sc.caveats.at(-1)).toBe('Automated checks can be wrong. Always read the official rules.');
  });
  it('any blocker fail => not-ready; empty => 100 ready', () => {
    expect(buildScoreCard([f('a', 'blocker', 'fail')], emptyFacts(), makeSnapshot({}), makePack()).verdict).toBe('not-ready');
    const empty = buildScoreCard([], emptyFacts(), makeSnapshot({}), makePack());
    expect([empty.readinessScore, empty.verdict]).toEqual([100, 'ready']);
  });
});
