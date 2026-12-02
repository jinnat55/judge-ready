import { describe, expect, it } from 'vitest';
import { checkAiSignals, extractAiSignals } from './aiSignals';
import { makeCtx, makeRule, makeSnapshot } from '../testing/makeSnapshot';
import { NO_AI_SIGNAL_DISCLAIMER } from '../config';
import type { CommitInfo } from '../types';

const commit = (sha: string, message: string, trailers: CommitInfo['trailers'] = [], login: string | null = 'dev'): CommitInfo => ({
  sha, message, authorName: 'n', authorEmail: 'e', authorLogin: login, authorType: login?.endsWith('[bot]') ? 'Bot' : 'User',
  authoredAt: '2026-11-21T00:00:00Z', committedAt: '2026-11-21T00:00:00Z', trailers,
});

describe('extractAiSignals', () => {
  it.skip('finds trailers, footers, bots and config files; de-duplicates per (tool, kind); ignores dependabot', () => {
    const snap = makeSnapshot({ 'CLAUDE.md': '#' }, {
      tree: [{ path: 'CLAUDE.md', type: 'blob', size: 1 }, { path: '.github/copilot-instructions.md', type: 'blob', size: 1 }],
      commits: [
        commit('c3', 'x\n\nCo-Authored-By: Claude <noreply@anthropic.com>', [{ key: 'Co-Authored-By', value: 'Claude <noreply@anthropic.com>' }]),
        commit('c2', 'y\n\n🤖 Generated with [Claude Code](https://claude.com/claude-code)\n\nCo-Authored-By: Claude <noreply@anthropic.com>', [{ key: 'Co-Authored-By', value: 'Claude <noreply@anthropic.com>' }]),
        commit('c1', 'bump', [], 'dependabot[bot]'),
      ],
    });
    const s = extractAiSignals(snap, 'We used Cursor AI.');
    expect(s.map((x) => `${x.kind}:${x.tool}`)).toEqual([
      'co-author-trailer:claude', 'generated-footer:claude', 'config-file:claude', 'config-file:copilot', 'readme-mention:cursor',
    ]);
    expect(s[0]!.commitSha).toBe('c3');
  });
});

describe('checkAiSignals', () => {
  const rule = makeRule('aiSignals');
  it.skip('always ends with the disclaimer', () => {
    const none = checkAiSignals(makeCtx(makeSnapshot({}), {}, rule));
    expect(none.status).toBe('unknown');
    expect(none.message.endsWith(NO_AI_SIGNAL_DISCLAIMER)).toBe(true);
    const some = checkAiSignals(makeCtx(makeSnapshot({}), { aiSignals: [{ tool: 'copilot', kind: 'co-author-trailer', evidence: 'Co-Authored-By: Copilot', commitSha: 'a' }] }, rule));
    expect(some.status).toBe('pass');
    expect(some.message.endsWith(NO_AI_SIGNAL_DISCLAIMER)).toBe(true);
  });
});
