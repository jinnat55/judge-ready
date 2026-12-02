import { describe, expect, it } from 'vitest';
import { checkAiDisclosure } from './aiDisclosure';
import { parseReadmeSections } from './readme';
import { makeCtx, makeRule, makeSnapshot } from '../testing/makeSnapshot';
import type { AiSignal } from '../types';

const rule = makeRule('aiDisclosure');
const ctxFor = (readme: string, aiSignals: AiSignal[] = [], extra: Record<string, string> = {}) =>
  makeCtx(makeSnapshot({ 'README.md': readme, ...extra }), { readmePath: 'README.md', readmeSections: parseReadmeSections(readme), aiSignals }, rule);
const claudeTrailer: AiSignal = { tool: 'claude', kind: 'co-author-trailer', evidence: 'Co-Authored-By: Claude <noreply@anthropic.com>', commitSha: 'abc' };

describe('checkAiDisclosure', () => {
  it.skip('pass: dedicated section naming tools', () => {
    const out = checkAiDisclosure(ctxFor('# App\n## AI disclosure\nWe used ChatGPT for copy and Claude Code for tests.'));
    expect(out.status).toBe('pass');
    expect(out.message).toMatch(/ChatGPT/);
    expect(out.message).toMatch(/Claude/);
  });
  it.skip('pass: dedicated docs/AI_DISCLOSURE.md file', () => {
    expect(checkAiDisclosure(ctxFor('# App', [], { 'docs/AI_DISCLOSURE.md': 'We used GitHub Copilot.' })).status).toBe('pass');
  });
  it.skip('pass: explicit no-AI statement with no signals', () => {
    expect(checkAiDisclosure(ctxFor('# App\nNo AI tools were used in this project.')).status).toBe('pass');
  });
  it.skip('warn: passing mention only', () => {
    expect(checkAiDisclosure(ctxFor('# App\nThis app calls Gemini to summarise text.')).status).toBe('warn');
  });
  it.skip('warn: no-AI statement contradicted by commit signals', () => {
    expect(checkAiDisclosure(ctxFor('# App\nNo AI tools were used.', [claudeTrailer])).status).toBe('warn');
  });
  it.skip('fail: nothing, and message cites signals when present', () => {
    const out = checkAiDisclosure(ctxFor('# App\nA notes app.', [claudeTrailer]));
    expect(out.status).toBe('fail');
    expect(out.message).toMatch(/Claude/);
  });
});
