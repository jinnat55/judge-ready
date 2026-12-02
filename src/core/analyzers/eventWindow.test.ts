import { describe, expect, it } from 'vitest';
import { checkEventWindow, extractEventWindow } from './eventWindow';
import { parseReadmeSections } from './readme';
import { makeCtx, makePack, makeRule, makeSnapshot } from '../testing/makeSnapshot';
import type { CommitInfo } from '../types';

const c = (sha: string, date: string): CommitInfo => ({ sha, message: 'm', authorName: 'a', authorEmail: 'e', authorLogin: null, authorType: 'User', authoredAt: date, committedAt: date, trailers: [] });

describe('extractEventWindow', () => {
  it.skip('detects a statement and counts commits around pack dates', () => {
    const md = '# App\n## Built during Test Hack\nEverything was built during the hackathon.';
    const snap = makeSnapshot({ 'README.md': md }, { commits: [c('3', '2026-11-22T10:00:00Z'), c('2', '2026-11-21T10:00:00Z'), c('1', '2026-10-01T10:00:00Z')] });
    const f = extractEventWindow(snap, parseReadmeSections(md), makePack([], { startsAt: '2026-11-20T00:00:00Z', endsAt: '2026-11-23T00:00:00Z' }));
    expect(f).toMatchObject({ statementFound: true, firstCommitAt: '2026-10-01T10:00:00Z', lastCommitAt: '2026-11-22T10:00:00Z', commitsInWindow: 2, commitsBeforeWindow: 1 });
  });
  it.skip('commit counts are null without pack dates', () => {
    const f = extractEventWindow(makeSnapshot({}, { commits: [c('1', '2026-11-22T10:00:00Z')] }), [], makePack());
    expect(f.commitsInWindow).toBeNull();
  });
});

describe('checkEventWindow', () => {
  const rule = makeRule('eventWindow');
  const ew = { statementFound: false, statementEvidence: [], firstCommitAt: null, lastCommitAt: null, commitsInWindow: null, commitsBeforeWindow: null };
  it.skip('pass with statement', () => expect(checkEventWindow(makeCtx(makeSnapshot({}), { eventWindow: { ...ew, statementFound: true } }, rule)).status).toBe('pass'));
  it.skip('warn without statement and without dates', () => expect(checkEventWindow(makeCtx(makeSnapshot({}), { eventWindow: ew }, rule)).status).toBe('warn'));
  it.skip('fail when pre-window commits exist without statement', () =>
    expect(checkEventWindow(makeCtx(makeSnapshot({}), { eventWindow: { ...ew, commitsInWindow: 2, commitsBeforeWindow: 1 } }, rule)).status).toBe('fail'));
});
