import type { DrillAnswer, DrillResult, Question } from '../types';
import { notImplemented } from '../errors';

/**
 * Score a finished (or partially answered) drill. Unanswered questions count as missed.
 * score = round(100 * correct / total) (0 if total 0). byCategory counts every question.
 * weakAreas: categories with missed >= 1, label/tip from CATEGORY_META, evidence = evidence of missed questions
 * (max 3), sorted by missed desc then CATEGORY_ORDER. insufficientData = questions.length < DRILL_MIN_QUESTIONS.
 * Answers whose questionId is unknown are ignored. If a question has several answers, the LAST one counts.
 * TODO(sonnet): implement.
 */
export function scoreDrill(questions: readonly Question[], answers: readonly DrillAnswer[]): DrillResult {
  return notImplemented(`scoreDrill(${questions.length}, ${answers.length})`);
}
