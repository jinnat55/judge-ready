import { describe, expect, it } from 'vitest';
import { generateQuestions } from './generateQuestions';
import { runCheck } from '../pipeline';
import { emptyFacts } from '../facts/buildFacts';
import { makeSnapshot } from '../testing/makeSnapshot';
import type { Question, RepoFacts } from '../types';

const SEEDS = Array.from({ length: 40 }, (_, i) => i * 7919 + 1);

async function fixtureQuestions(id: 'sample-weak' | 'sample-strong', seed: number): Promise<{ qs: Question[]; facts: RepoFacts }> {
  const r = await runCheck({ kind: 'fixture', fixtureId: id, packId: 'launchpad-hacks' }, { fixtureDelayMs: 0 });
  return { qs: generateQuestions(r.facts, r.snapshot, { seed }), facts: r.facts };
}

describe('drill quality (property tests over many seeds)', () => {
  for (const id of ['sample-weak', 'sample-strong'] as const) {
    it(`${id}: exactly one correct option, 4 distinct options, stable ids, max 10`, async () => {
      const base = (await fixtureQuestions(id, 1)).qs.map((q) => q.id).sort();
      for (const seed of SEEDS) {
        const { qs } = await fixtureQuestions(id, seed);
        expect(qs.length).toBeLessThanOrEqual(10);
        expect(qs.map((q) => q.id).sort()).toEqual(base);
        expect(new Set(qs.map((q) => q.id)).size).toBe(qs.length);
        for (const q of qs) {
          expect(q.options).toHaveLength(4);
          expect(new Set(q.options.map((o) => o.trim().toLowerCase())).size).toBe(4);
          expect(q.options.filter((o) => o === q.options[q.correctIndex])).toHaveLength(1);
          expect(q.options.every((o) => o.trim().length > 0)).toBe(true);
          expect(q.explanation.length).toBeGreaterThan(10);
          // the prompt must not leak the answer
          expect(q.prompt.toLowerCase()).not.toContain((q.options[q.correctIndex] as string).toLowerCase());
        }
      }
    });
  }

  it('strong sample: run-command distractors are never equivalent start commands', async () => {
    for (const seed of SEEDS) {
      const { qs } = await fixtureQuestions('sample-strong', seed);
      const q = qs.find((x) => x.category === 'run-command');
      expect(q?.options[q.correctIndex]).toBe('npm run dev');
      for (const o of q?.options ?? []) expect(/^(npm|yarn|pnpm|bun)\b/.test(o) && o !== 'npm run dev').toBe(false);
    }
  });

  it('weak sample: env-var distractors are never read by the same file; no second question about the same file', async () => {
    for (const seed of SEEDS.slice(0, 10)) {
      const { qs, facts } = await fixtureQuestions('sample-weak', seed);
      const envQs = qs.filter((q) => q.category === 'env-vars');
      expect(envQs).toHaveLength(1); // both variables live in app.py -> one honest question
      const q = envQs[0] as Question;
      const readHere = facts.envVars.filter((v) => v.refs.some((r) => r.path === 'app.py')).map((v) => v.name);
      expect(readHere).toContain(q.options[q.correctIndex]);
      expect(q.options.filter((o) => readHere.includes(o))).toHaveLength(1);
    }
  });

  it('framework question never offers another detected framework as a distractor', async () => {
    const facts: RepoFacts = {
      ...emptyFacts(),
      framework: {
        primary: { name: 'Next.js', category: 'fullstack', evidence: [{ path: 'package.json' }] },
        buildTool: null,
        all: [
          { name: 'Next.js', category: 'fullstack', evidence: [{ path: 'package.json' }] },
          { name: 'React', category: 'frontend', evidence: [{ path: 'package.json' }] },
        ],
      },
    };
    for (const seed of SEEDS) {
      const q = generateQuestions(facts, makeSnapshot({}), { seed }).find((x) => x.category === 'framework');
      expect(q).toBeDefined();
      expect(q?.options).not.toContain('React');
    }
  });

  it('tiny / empty repos: fewer honest questions, never junk', () => {
    expect(generateQuestions(emptyFacts(), makeSnapshot({}))).toEqual([]);
    // only a license is known -> a single question, and "No license" is not claimed without a file tree
    const onlyLicense: RepoFacts = { ...emptyFacts(), licenseInfo: { path: 'LICENSE', spdxId: 'MIT', name: 'MIT License', osiApproved: true, source: 'file-heuristic' } };
    const qs = generateQuestions(onlyLicense, makeSnapshot({ LICENSE: 'MIT' }));
    expect(qs.map((q) => q.category)).toEqual(['license']);
    const unrecognised: RepoFacts = { ...emptyFacts(), licenseInfo: { path: 'LICENSE', spdxId: null, name: null, osiApproved: null, source: 'none' } };
    expect(generateQuestions(unrecognised, makeSnapshot({ LICENSE: 'custom' }))).toEqual([]);
  });

  it('respects opts.max and the default seed is stable per repo@sha', async () => {
    const r = await runCheck({ kind: 'fixture', fixtureId: 'sample-strong', packId: 'launchpad-hacks' }, { fixtureDelayMs: 0 });
    expect(generateQuestions(r.facts, r.snapshot, { max: 3 })).toHaveLength(3);
    expect(generateQuestions(r.facts, r.snapshot)).toEqual(generateQuestions(r.facts, r.snapshot));
    expect(generateQuestions(r.facts, { ...r.snapshot, sha: 'd'.repeat(40) }).map((q) => q.id).sort()).toEqual(
      generateQuestions(r.facts, r.snapshot).map((q) => q.id).sort(),
    );
  });
});
