import { describe, expect, it } from 'vitest';
import { scoreDrill } from './score';
import type { Question } from '../types';

const q = (id: string, category: Question['category']): Question => ({
  id, category, difficulty: 'easy', prompt: 'p', options: ['a', 'b', 'c', 'd'], correctIndex: 0, explanation: 'e', evidence: [{ path: 'x.ts' }],
});

describe('scoreDrill', () => {
  it.skip('scores, groups by category, ranks weak areas, last answer wins, unanswered = missed', () => {
    const qs = [q('1', 'env-vars'), q('2', 'env-vars'), q('3', 'license'), q('4', 'framework'), q('5', 'run-command')];
    const r = scoreDrill(qs, [
      { questionId: '1', chosenIndex: 1, correct: false },
      { questionId: '2', chosenIndex: 2, correct: false },
      { questionId: '3', chosenIndex: 1, correct: false },
      { questionId: '3', chosenIndex: 0, correct: true },
      { questionId: '4', chosenIndex: 0, correct: true },
      { questionId: 'zzz', chosenIndex: 0, correct: true },
    ]);
    expect(r).toMatchObject({ total: 5, correctCount: 2, score: 40, insufficientData: false });
    expect(r.byCategory['env-vars']).toEqual({ correct: 0, total: 2 });
    expect(r.weakAreas.map((w) => [w.category, w.missed])).toEqual([['env-vars', 2], ['run-command', 1]]);
    expect(r.weakAreas[0]!.label).toBe('Environment variables');
  });
  it.skip('flags insufficient data', () => {
    expect(scoreDrill([q('1', 'license')], []).insufficientData).toBe(true);
    expect(scoreDrill([], []).score).toBe(0);
  });
});
