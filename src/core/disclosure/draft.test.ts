import { describe, expect, it } from 'vitest';
import { buildDisclosureDraft } from './draft';
import { emptyFacts } from '../facts/buildFacts';
import { makePack, makeSnapshot } from '../testing/makeSnapshot';

describe('buildDisclosureDraft', () => {
  it.skip('empty facts -> all four sections with placeholders', () => {
    const d = buildDisclosureDraft(emptyFacts(), makeSnapshot({}), makePack());
    expect(d.sections.map((s) => s.id)).toEqual(['ai-tools', 'third-party', 'limitations', 'event-window']);
    expect(d.sections.every((s) => !s.complete)).toBe(true);
    expect(d.markdown.startsWith('## Disclosures')).toBe(true);
    expect(d.markdown).toContain('### Built during Test Hack');
    for (const p of d.placeholders) expect(d.markdown).toContain(p.token);
  });
  it.skip('lists detected deps and AI tools', () => {
    const facts = {
      ...emptyFacts(),
      dependencies: [{ ecosystem: 'npm' as const, name: 'zod', version: '^3', dev: false, manifestPath: 'package.json' }],
      aiSignals: [{ tool: 'claude' as const, kind: 'co-author-trailer' as const, evidence: 'Co-Authored-By: Claude', commitSha: 'a' }],
    };
    const d = buildDisclosureDraft(facts, makeSnapshot({}), makePack());
    expect(d.markdown).toContain('- `zod` (^3), npm');
    expect(d.markdown).toContain('Claude (Anthropic)');
    expect(d.sections.find((s) => s.id === 'third-party')!.complete).toBe(true);
  });
});
