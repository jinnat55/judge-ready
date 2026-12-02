import { describe, expect, it } from 'vitest';
import { appReducer, initialState } from './state';
import { JudgeReadyError } from '../core/errors';
import type { CheckReport } from '../core/types';

describe('appReducer (final, runs now)', () => {
  it('strips the token on START_CHECK', () => {
    const s = appReducer(initialState, { type: 'START_CHECK', input: { kind: 'url', url: 'a/b', packId: 'p', token: 'secret-token' } });
    expect(s.screen).toBe('scanning');
    expect(JSON.stringify(s)).not.toContain('secret-token');
  });
  it('returns to landing with the error and last input on failure', () => {
    const scanning = appReducer(initialState, { type: 'START_CHECK', input: { kind: 'fixture', fixtureId: 'sample-weak', packId: 'p' } });
    const s = appReducer(scanning, { type: 'CHECK_FAILED', error: new JudgeReadyError('rate-limited', 'x') });
    expect(s).toMatchObject({ screen: 'landing', lastInput: { kind: 'fixture' } });
  });
  it('runs the drill flow and back', () => {
    const report = {} as CheckReport;
    let s = appReducer(appReducer(initialState, { type: 'START_CHECK', input: { kind: 'fixture', fixtureId: 'sample-weak', packId: 'p' } }), { type: 'CHECK_SUCCEEDED', report });
    s = appReducer(s, { type: 'START_DRILL', questions: [] });
    expect(s.screen).toBe('drill');
    s = appReducer(s, { type: 'ANSWER', answer: { questionId: 'q', chosenIndex: 1, correct: false } });
    s = appReducer(s, { type: 'ANSWER', answer: { questionId: 'q', chosenIndex: 0, correct: true } });
    expect(s.screen === 'drill' && s.session.answers).toEqual([{ questionId: 'q', chosenIndex: 0, correct: true }]);
    s = appReducer(s, { type: 'BACK_TO_RESULTS' });
    expect(s.screen).toBe('results');
  });
  it('ignores invalid transitions', () => {
    expect(appReducer(initialState, { type: 'NEXT_QUESTION' })).toBe(initialState);
  });
});
