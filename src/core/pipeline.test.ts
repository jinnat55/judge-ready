import { describe, expect, it } from 'vitest';
import { runCheck } from './pipeline';
import type { CheckReport, FindingStatus } from './types';
import { NO_AI_SIGNAL_DISCLAIMER } from './config';
import { generateQuestions } from './drill/generateQuestions';
import { DRILL_MIN_QUESTIONS } from './config';

/**
 * END-TO-END ACCEPTANCE (the most important tests). Both fixtures with the launchpad-hacks pack must produce
 * exactly these statuses. Change it.skip -> it once every module is implemented.
 */
const statuses = (r: CheckReport): Record<string, FindingStatus> => Object.fromEntries(r.findings.map((f) => [f.ruleId, f.status]));

describe('pipeline on bundled fixtures (launchpad-hacks)', () => {
  it.skip('strong sample is ready', async () => {
    const r = await runCheck({ kind: 'fixture', fixtureId: 'sample-strong', packId: 'launchpad-hacks' });
    expect(statuses(r)).toEqual({
      'ai-disclosure': 'pass', 'third-party-disclosure': 'pass', 'accessible-demo': 'pass', 'honest-limitations': 'pass',
      'setup-steps': 'pass', 'no-secrets': 'pass', 'event-window': 'pass', 'readme-present': 'pass', 'license': 'pass',
      'env-vars-documented': 'pass', 'entry-point': 'pass', 'tech-stack': 'pass', 'external-services': 'pass', 'ai-signals': 'pass',
    });
    expect(r.scorecard.verdict).toBe('ready');
    expect(r.scorecard.readinessScore).toBe(100);
    expect(r.scorecard.judgeView.map((j) => j.answer)).toEqual(['yes', 'yes', 'yes', 'yes']);
    expect(r.facts.framework.primary?.name).toBe('React');
    expect(r.facts.framework.buildTool?.name).toBe('Vite');
    expect(r.facts.entryPoints[0]?.path).toBe('src/main.tsx');
    expect(r.facts.envVars.map((e) => e.name)).toEqual(['VITE_MAPTILER_KEY']);
    expect(r.facts.aiSignals.map((s) => `${s.tool}:${s.kind}`)).toEqual(expect.arrayContaining(['claude:co-author-trailer', 'claude:generated-footer', 'claude:config-file']));
    expect(r.disclosure.sections.find((s) => s.id === 'third-party')?.complete).toBe(true);
  });

  it.skip('weak sample is not ready, with masked secrets and an AI-signal contradiction', async () => {
    const r = await runCheck({ kind: 'fixture', fixtureId: 'sample-weak', packId: 'launchpad-hacks' });
    expect(statuses(r)).toEqual({
      'ai-disclosure': 'fail', 'third-party-disclosure': 'fail', 'accessible-demo': 'fail', 'honest-limitations': 'fail',
      'setup-steps': 'fail', 'no-secrets': 'fail', 'event-window': 'warn', 'readme-present': 'warn', 'license': 'fail',
      'env-vars-documented': 'warn', 'entry-point': 'pass', 'tech-stack': 'warn', 'external-services': 'warn', 'ai-signals': 'pass',
    });
    expect(r.scorecard.verdict).toBe('not-ready');
    expect(r.scorecard.readinessScore).toBe(10);
    expect(r.scorecard.topFixes).toHaveLength(3);
    const aiDisc = r.findings.find((f) => f.ruleId === 'ai-disclosure')!;
    expect(aiDisc.message).toMatch(/cursor/i);
    const json = JSON.stringify(r);
    expect(json).not.toContain('q7Rk2LmZ9vX4pT8wB3nC6yH1'); // secret value must never appear unmasked
    expect(r.facts.secretsFindings.map((s) => s.patternId).sort()).toEqual(['committed-env-file', 'generic-assignment']);
    expect(r.findings.find((f) => f.ruleId === 'ai-signals')!.message).toContain(NO_AI_SIGNAL_DISCLAIMER);
    expect(r.disclosure.placeholders.length).toBeGreaterThan(0);
  });

  it.skip('drill is deterministic and has enough questions for both fixtures', async () => {
    for (const fixtureId of ['sample-weak', 'sample-strong'] as const) {
      const r = await runCheck({ kind: 'fixture', fixtureId, packId: 'launchpad-hacks' });
      const q1 = generateQuestions(r.facts, r.snapshot);
      const q2 = generateQuestions(r.facts, r.snapshot);
      expect(q1).toEqual(q2);
      expect(q1.length).toBeGreaterThanOrEqual(DRILL_MIN_QUESTIONS);
      for (const q of q1) {
        expect(new Set(q.options.map((o) => o.toLowerCase())).size).toBe(4);
        expect(q.options[q.correctIndex]).toBeTruthy();
      }
    }
  });

  it.skip('removes the token from the returned input', async () => {
    // Use an injected fetchImpl that serves sample-strong-shaped responses; assert report.input.token is undefined.
  });
});
