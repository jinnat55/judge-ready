import type { DrillAnswer, DrillResult, FileRef, Question, QuestionCategory, WeakArea } from '../types';
import { DRILL_MIN_QUESTIONS } from '../config';
import { CATEGORY_META, CATEGORY_ORDER } from './pools';

/**
 * Score a finished (or partially answered) drill. Unanswered questions count as missed.
 * score = round(100 * correct / total) (0 if total 0). byCategory counts every question.
 * weakAreas: categories with missed >= 1, label/tip from CATEGORY_META, evidence = evidence of missed questions
 * (max 3), sorted by missed desc then CATEGORY_ORDER. insufficientData = questions.length < DRILL_MIN_QUESTIONS.
 * Answers whose questionId is unknown are ignored. If a question has several answers, the LAST one counts.
 */
export function scoreDrill(questions: readonly Question[], answers: readonly DrillAnswer[]): DrillResult {
  const last = new Map<string, DrillAnswer>();
  const known = new Set(questions.map((q) => q.id));
  for (const a of answers) if (known.has(a.questionId)) last.set(a.questionId, a);

  const byCategory: DrillResult['byCategory'] = {};
  const missedQs = new Map<QuestionCategory, Question[]>();
  let correctCount = 0;
  for (const q of questions) {
    const entry = byCategory[q.category] ?? { correct: 0, total: 0 };
    entry.total++;
    const ans = last.get(q.id);
    // Recompute from the chosen index instead of trusting the caller's `correct` flag.
    const ok = ans !== undefined && ans.chosenIndex === q.correctIndex;
    if (ok) {
      entry.correct++;
      correctCount++;
    } else {
      missedQs.set(q.category, [...(missedQs.get(q.category) ?? []), q]);
    }
    byCategory[q.category] = entry;
  }

  const weakAreas: WeakArea[] = [...missedQs.entries()]
    .map(([category, missed]): WeakArea => {
      const evidence: FileRef[] = [];
      for (const q of missed) {
        for (const e of q.evidence) {
          if (evidence.length < 3 && !evidence.some((x) => x.path === e.path && x.line === e.line)) evidence.push(e);
        }
      }
      return {
        category,
        label: CATEGORY_META[category].label,
        missed: missed.length,
        total: byCategory[category]?.total ?? missed.length,
        tip: CATEGORY_META[category].tip,
        evidence,
      };
    })
    .sort((a, b) => b.missed - a.missed || CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category));

  const total = questions.length;
  return {
    total,
    correctCount,
    score: total === 0 ? 0 : Math.round((100 * correctCount) / total),
    byCategory,
    weakAreas,
    insufficientData: total < DRILL_MIN_QUESTIONS,
  };
}
