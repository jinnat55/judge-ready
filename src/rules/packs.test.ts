import { describe, expect, it } from 'vitest';
import { BUNDLED_PACKS, getPack } from './index';
import { validateRulePack } from '../core/rules/engine';
import { isAnalyzerId } from '../core/analyzers/registry';

describe('bundled rule packs (data, runs now)', () => {
  it.each(BUNDLED_PACKS.map((p) => [(p as { id: string }).id, p]))('%s references only registered analyzers and has unique ids', (_id, pack) => {
    const rules = (pack as { rules: { id: string; analyzerId: string; severity: string }[] }).rules;
    expect(rules.length).toBeGreaterThan(0);
    expect(new Set(rules.map((r) => r.id)).size).toBe(rules.length);
    for (const r of rules) {
      expect(isAnalyzerId(r.analyzerId), `${r.id} -> ${r.analyzerId}`).toBe(true);
      expect(['blocker', 'warning', 'info']).toContain(r.severity);
    }
  });

  it('launchpad-hacks covers every requirement from the official rules', () => {
    const pack = BUNDLED_PACKS.find((p) => (p as { id: string }).id === 'launchpad-hacks') as { rules: { analyzerId: string; severity: string }[]; judgingCriteria: unknown[] };
    const blockers = pack.rules.filter((r) => r.severity === 'blocker').map((r) => r.analyzerId).sort();
    expect(blockers).toEqual(['aiDisclosure', 'demoLink', 'eventWindow', 'limitations', 'secrets', 'setup', 'thirdParty']);
    expect(pack.judgingCriteria).toHaveLength(4);
  });
});

describe('validateRulePack / getPack', () => {
  it.skip('validates bundled packs', () => {
    for (const p of BUNDLED_PACKS) expect(() => validateRulePack(p)).not.toThrow();
    expect(getPack('launchpad-hacks').rules.length).toBeGreaterThan(5);
  });
  it.skip('rejects unknown analyzers and duplicate ids, listing all problems', () => {
    const bad = { ...(BUNDLED_PACKS[0] as object), rules: [
      { id: 'a', title: 't', severity: 'blocker', description: 'd', whyItMatters: 'w', sourceNote: 's', analyzerId: 'nope', fixHint: 'f' },
      { id: 'a', title: 't', severity: 'fatal', description: 'd', whyItMatters: 'w', sourceNote: 's', analyzerId: 'license', fixHint: 'f' },
    ] };
    expect(() => validateRulePack(bad)).toThrow(/nope.*;.*(duplicate|fatal)/i);
  });
  it.skip('getPack throws unknown-pack', () => {
    expect(() => getPack('missing')).toThrow(expect.objectContaining({ code: 'unknown-pack' }));
  });
});
