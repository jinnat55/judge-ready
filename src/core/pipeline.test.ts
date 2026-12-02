import { describe, expect, it } from 'vitest';
import { runCheck } from './pipeline';
import type { CheckReport, FindingStatus } from './types';
import { NO_AI_SIGNAL_DISCLAIMER } from './config';
import { generateQuestions } from './drill/generateQuestions';
import { DRILL_MIN_QUESTIONS } from './config';
import { loadFixture } from './fixtures/loadFixture';

/**
 * END-TO-END ACCEPTANCE (the most important tests). Both fixtures with the launchpad-hacks pack must produce
 * exactly these statuses. These acceptance tests are all enabled.
 */
const statuses = (r: CheckReport): Record<string, FindingStatus> => Object.fromEntries(r.findings.map((f) => [f.ruleId, f.status]));

describe('pipeline on bundled fixtures (launchpad-hacks)', () => {
  it('strong sample is ready', async () => {
    const r = await runCheck({ kind: 'fixture', fixtureId: 'sample-strong', packId: 'launchpad-hacks' }, { fixtureDelayMs: 0 });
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

  it('weak sample is not ready, with masked secrets and an AI-signal contradiction', async () => {
    const r = await runCheck({ kind: 'fixture', fixtureId: 'sample-weak', packId: 'launchpad-hacks' }, { fixtureDelayMs: 0 });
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

  it('drill is deterministic and has enough questions for both fixtures', async () => {
    for (const fixtureId of ['sample-weak', 'sample-strong'] as const) {
      const r = await runCheck({ kind: 'fixture', fixtureId, packId: 'launchpad-hacks' }, { fixtureDelayMs: 0 });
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

  it('removes the token from the returned input and never leaks it', async () => {
    const SHA = 'b'.repeat(40);
    const strong = loadFixture('sample-strong');
    const fetchImpl = (async (input: RequestInfo | URL) => {
      const url = String(input);
      const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { 'x-ratelimit-limit': '5000', 'x-ratelimit-remaining': '4990', 'x-ratelimit-reset': '1800000000' } });
      if (url.startsWith('https://raw.githubusercontent.com/')) {
        const path = decodeURIComponent(url.split(`/${SHA}/`)[1] ?? '');
        const text = strong.files[path];
        return text === undefined ? new Response('', { status: 404 }) : new Response(text);
      }
      if (url.includes('/commits?')) return json([{ sha: SHA, commit: { message: 'x', author: { name: 'a', email: 'e', date: '2026-11-21T00:00:00Z' }, committer: { date: '2026-11-21T00:00:00Z' } }, author: { login: 'a', type: 'User' } }]);
      if (url.includes('/git/trees/')) return json({ tree: strong.tree, truncated: false });
      return json({ name: 'trail-buddy', owner: { login: 'example-team' }, default_branch: 'main', description: strong.description, homepage: strong.homepage, license: { spdx_id: 'MIT' }, topics: [], private: false });
    }) as typeof fetch;
    const progress: string[] = [];
    const r = await runCheck(
      { kind: 'url', url: 'https://github.com/example-team/trail-buddy', packId: 'launchpad-hacks', token: 'ghp_SHOULDNOTLEAK' },
      { fetchImpl, onProgress: (p) => progress.push(p.stage) },
    );
    expect(r.input).toEqual({ kind: 'url', url: 'https://github.com/example-team/trail-buddy', packId: 'launchpad-hacks' });
    expect('token' in r.input).toBe(false);
    expect(JSON.stringify(r)).not.toContain('ghp_SHOULDNOTLEAK');
    expect(r.snapshot.apiRequestsUsed).toBe(3);
    expect(r.rateLimit?.remaining).toBe(4990);
    expect(r.findings.find((f) => f.ruleId === 'no-secrets')?.status).toBe('pass');
    // evidence links are pinned to the scanned sha for live scans
    const lic = r.findings.find((f) => f.ruleId === 'license')!;
    expect(lic.evidence.find((e) => e.path)?.url).toBe(`https://github.com/example-team/trail-buddy/blob/${SHA}/LICENSE`);
    expect(progress[0]).toBe('resolving');
    expect(progress).toContain('analyzing');
    expect(progress.at(-1)).toBe('done');
  });

  it('rejects with aborted when the signal is already aborted, and throws unknown-pack', async () => {
    const ctrl = new AbortController();
    ctrl.abort();
    await expect(runCheck({ kind: 'fixture', fixtureId: 'sample-weak', packId: 'launchpad-hacks' }, { signal: ctrl.signal, fixtureDelayMs: 0 })).rejects.toMatchObject({ code: 'aborted' });
    await expect(runCheck({ kind: 'fixture', fixtureId: 'sample-weak', packId: 'nope' })).rejects.toMatchObject({ code: 'unknown-pack' });
    await expect(runCheck({ kind: 'url', url: 'not a url', packId: 'launchpad-hacks' })).rejects.toMatchObject({ code: 'invalid-url' });
  });

  it('also runs with the generic-devpost pack', async () => {
    const r = await runCheck({ kind: 'fixture', fixtureId: 'sample-strong', packId: 'generic-devpost' }, { fixtureDelayMs: 0 });
    expect(r.findings.length).toBeGreaterThan(5);
    expect(r.scorecard.judgeView).toHaveLength(4);
  });
});
