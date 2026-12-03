import { describe, expect, it } from 'vitest';
import { runCheck } from '../pipeline';
import { emptyFacts } from '../facts/buildFacts';
import { makePack, makeSnapshot } from '../testing/makeSnapshot';
import { generateQa, qaToMarkdown, QA_MAX_QUESTIONS } from './generateQa';
import type { CheckReport } from '../types';

const run = (id: 'sample-weak' | 'sample-strong', pack = 'launchpad-hacks'): Promise<CheckReport> =>
  runCheck({ kind: 'fixture', fixtureId: id, packId: pack }, { fixtureDelayMs: 0 });

describe('generateQa', () => {
  it('strong fixture: 8 to 12 questions with evidence and a 3-bullet scaffold each', async () => {
    const r = await run('sample-strong');
    const qa = generateQa(r.facts, r.snapshot, r.pack);
    expect(qa.length).toBeGreaterThanOrEqual(8);
    expect(qa.length).toBeLessThanOrEqual(QA_MAX_QUESTIONS);
    expect(new Set(qa.map((q) => q.id)).size).toBe(qa.length);
    for (const q of qa) {
      expect(q.question.endsWith('?')).toBe(true);
      expect(q.whyAsked.length).toBeGreaterThan(20);
      expect(q.evidence.length).toBeGreaterThan(0);
      expect(q.scaffold).toHaveLength(3);
      for (const b of q.scaffold) expect(b).toContain('[[FILL IN:');
    }
    const cats = qa.map((q) => q.category);
    expect(cats).toEqual(expect.arrayContaining(['run-it', 'stack', 'entry-point', 'external-failure', 'env-var', 'event-window', 'ai-use', 'limitations', 'secrets', 'next-steps']));
    const run1 = qa.find((q) => q.category === 'run-it');
    expect(run1?.evidence[0]).toContain('npm run dev');
    const env = qa.find((q) => q.category === 'env-var');
    expect(env?.question).toContain('VITE_MAPTILER_KEY');
    expect(env?.evidence.join(' ')).toContain('src/api/geocode.ts:1');
    const ext = qa.filter((q) => q.category === 'external-failure');
    expect(ext.map((q) => q.question).join(' ')).toContain('api.maptiler.com');
    const ev = qa.find((q) => q.category === 'event-window');
    expect(ev?.evidence[0]).toContain('6 commits inside the event window and 0 before it');
    expect(qa.find((q) => q.category === 'limitations')?.evidence[0]).toContain('Known limitations');
  });

  it('weak fixture: skips run-it (no run command), shows absent limitations and a masked secrets question', async () => {
    const r = await run('sample-weak');
    const qa = generateQa(r.facts, r.snapshot, r.pack);
    expect(qa.length).toBeGreaterThanOrEqual(8);
    expect(qa.some((q) => q.category === 'run-it')).toBe(false);
    expect(qa.find((q) => q.category === 'limitations')?.evidence[0]).toMatch(/No limitations section found/);
    const sec = qa.find((q) => q.category === 'secrets');
    expect(sec).toBeDefined();
    expect(sec?.evidence.join('\n')).toContain('value masked');
    expect(qaToMarkdown(qa)).not.toContain('q7Rk2LmZ9vX4pT8wB3nC6yH1');
    expect(JSON.stringify(qa)).not.toContain('q7Rk2LmZ9vX4pT8wB3nC6yH1');
  });

  it('skips the event-window question when the pack has no dates', async () => {
    const r = await run('sample-strong', 'generic-devpost');
    expect(generateQa(r.facts, r.snapshot, r.pack).some((q) => q.category === 'event-window')).toBe(false);
  });

  it('is deterministic for the same repo and commit', async () => {
    const r = await run('sample-strong');
    expect(generateQa(r.facts, r.snapshot, r.pack)).toEqual(generateQa(r.facts, r.snapshot, r.pack));
  });

  it('empty facts produce no questions, and a tiny repo produces fewer than a full one', async () => {
    const snap = makeSnapshot({});
    expect(generateQa(emptyFacts(), snap, makePack())).toEqual([]);
    const md = qaToMarkdown([]);
    expect(md).toContain('Not enough repository facts');
    const full = await run('sample-strong');
    const tiny = { ...emptyFacts(), coverage: { filesScanned: 1, textFilesInTree: 1 }, readmePath: 'README.md' };
    const qa = generateQa(tiny, snap, makePack());
    expect(qa.length).toBeLessThan(generateQa(full.facts, full.snapshot, full.pack).length);
    expect(qa.map((q) => q.category)).toEqual(['limitations', 'next-steps']);
  });

  it('qaToMarkdown lists every question, evidence and placeholder', async () => {
    const r = await run('sample-strong');
    const qa = generateQa(r.facts, r.snapshot, r.pack);
    const md = qaToMarkdown(qa);
    expect(md.startsWith('## Judge Q&A prep')).toBe(true);
    for (const q of qa) expect(md).toContain(q.question);
    expect(md.match(/\[\[FILL IN:/g)?.length).toBe(qa.length * 3 + 1); // + the intro line
  });
});
