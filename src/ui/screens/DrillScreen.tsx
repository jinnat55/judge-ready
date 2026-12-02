import type { CheckReport, DrillAnswer } from '../../core/types';
import type { DrillSession } from '../state';

export interface DrillScreenProps {
  report: CheckReport;
  session: DrillSession;
  onAnswer: (answer: DrillAnswer) => void;
  onNext: () => void;
  /** Called when the last question is answered and the user asks for results. */
  onFinish: () => void;
  onBack: () => void;
}

/**
 * Screen 4. One question at a time: prompt, 4 options as a radiogroup (arrow keys move, Enter/Space selects),
 * after answering: correct/incorrect feedback + explanation + evidence links; "Next". Progress "3 of 10".
 * When session.result is set: Comprehension score, per-category bars, weak areas with tips, "insufficient data"
 * note when result.insufficientData, buttons "Try again" (re-generate with same seed => same questions) and "Back to results".
 * If questions.length === 0: explain the repo has too few detectable facts and go back.
 * TODO(sonnet): implement interaction; TODO(opus-design): visuals.
 */
export function DrillScreen({ session, onAnswer, onNext, onFinish, onBack }: DrillScreenProps) {
  const q = session.questions[session.index];
  if (session.result) {
    return (
      <main className="jr-screen jr-drill">
        <h1>Comprehension score: {session.result.score}</h1>
        <ul>{session.result.weakAreas.map((w) => <li key={w.category}>{w.label}: {w.tip}</li>)}</ul>
        <button type="button" className="jr-btn" onClick={onBack}>Back to results</button>
      </main>
    );
  }
  if (!q) {
    return (
      <main className="jr-screen jr-drill">
        <button type="button" className="jr-btn jr-btn--primary" onClick={onFinish}>See my score</button>
        <button type="button" className="jr-btn" onClick={onBack}>Back to results</button>
      </main>
    );
  }
  return (
    <main className="jr-screen jr-drill">
      <p>Question {session.index + 1} of {session.questions.length}</p>
      <h1>{q.prompt}</h1>
      <div role="radiogroup" aria-label={q.prompt}>
        {q.options.map((o, i) => (
          <button key={o} type="button" role="radio" aria-checked={false} className="jr-option"
            onClick={() => onAnswer({ questionId: q.id, chosenIndex: i as 0 | 1 | 2 | 3, correct: i === q.correctIndex })}>{o}</button>
        ))}
      </div>
      <button type="button" className="jr-btn" onClick={onNext}>Next</button>
    </main>
  );
}
