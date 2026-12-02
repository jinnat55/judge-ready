import { describe, expect, it } from 'vitest';
import { parseTrailers, toCommitInfo } from './commitParse';

// Acceptance tests for Sonnet: change `it.skip` to `it` when implementing.
describe('parseTrailers', () => {
  it.skip('parses trailers in the last paragraph', () => {
    const msg = 'Add scanner\n\nBody text here.\n\nCo-Authored-By: Claude Opus <noreply@anthropic.com>\nSigned-off-by: Dev <d@x.io>';
    expect(parseTrailers(msg)).toEqual([
      { key: 'Co-Authored-By', value: 'Claude Opus <noreply@anthropic.com>' },
      { key: 'Signed-off-by', value: 'Dev <d@x.io>' },
    ]);
  });
  it.skip('returns [] for a subject-only message', () => {
    expect(parseTrailers('Co-Authored-By: Claude <x@y>')).toEqual([]);
  });
  it.skip('returns [] when the last paragraph has a non-trailer line', () => {
    expect(parseTrailers('Fix\n\nCo-Authored-By: A <a@b>\nthis is prose')).toEqual([]);
  });
  it.skip('ignores generated-with footers', () => {
    expect(parseTrailers('Fix\n\n🤖 Generated with [Claude Code](https://claude.com/claude-code)')).toEqual([]);
  });
});

describe('toCommitInfo', () => {
  it.skip('maps a bot commit', () => {
    const c = toCommitInfo({
      sha: 'abc',
      commit: { message: 'chore: bump', author: { name: 'dependabot[bot]', email: 'x@y', date: '2026-12-01T00:00:00Z' }, committer: { date: '2026-12-01T00:00:01Z' } },
      author: { login: 'dependabot[bot]', type: 'Bot' },
    });
    expect(c).toMatchObject({ sha: 'abc', authorType: 'Bot', authorLogin: 'dependabot[bot]', authoredAt: '2026-12-01T00:00:00Z', committedAt: '2026-12-01T00:00:01Z', trailers: [] });
  });
  it.skip('handles a commit with no linked GitHub user', () => {
    const c = toCommitInfo({ sha: 'd', commit: { message: 'x', author: null, committer: null }, author: null });
    expect(c).toMatchObject({ authorType: 'Unknown', authorLogin: null, authorName: '', authorEmail: '' });
  });
});
