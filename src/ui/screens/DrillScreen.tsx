import { useEffect, useRef, useState } from 'react';
import type { CheckReport, DrillAnswer, FileRef, Question, QuestionCategory } from '../../core/types';
import { CATEGORY_META } from '../../core/drill/pools';
import type { DrillSession } from '../state';
import { fileUrl } from '../links';
import { STATUS_META } from '../components';

export interface DrillScreenProps {
  report: CheckReport;
  session: DrillSession;
  onAnswer: (answer: DrillAnswer) => void;
  onNext: () => void;
  /** Called when the last question is answered and the user asks for results. */
  onFinish: () => void;
  onBack: () => void;
  /** Optional: restart the same questions with fresh answers ("Try again" on the result view). */
  onRetry?: () => void;
}

/**
 * Screen 4. One question at a time: prompt, 4 options as a radiogroup (arrow keys move focus, Enter/Space answers),
 * after answering: correct/incorrect feedback + explanation + evidence links; "Next". Progress "3 of 10".
 * When session.result is set: Comprehension score, per-category bars, weak areas with tips, "insufficient data"
 * note when result.insufficientData, buttons "Try again" and "Back to results".
 * If questions.length === 0: explain the repo has too few detectable facts and go back.
 * TODO(opus-design): visuals.
 */
export function DrillScreen({ report, session, onAnswer, onNext, onFinish, onBack, onRetry }: DrillScreenProps) {
  const { questions, result } = session;

  if (result) return <ResultView report={report} session={session} onBack={onBack} onRetry={onRetry} />;

  if (questions.length === 0) {
    return (
      <main className="jr-screen jr-drill">
        <h1>Not enough facts to quiz you</h1>
        <p>
          Judge-Ready could not detect enough about this repository (entry point, framework, dependencies, settings) to write honest
          questions, and it will not make up filler. Add a README with run commands and a dependency manifest, then check again.
        </p>
        <p><button type="button" className="jr-btn jr-btn--primary" onClick={onBack}>Back to results</button></p>
      </main>
    );
  }

  const q = questions[session.index];
  if (!q) {
    return (
      <main className="jr-screen jr-drill">
        <h1>All questions answered</h1>
        <div className="jr-actions">
          <button type="button" className="jr-btn jr-btn--primary" onClick={onFinish}>See my score</button>
          <button type="button" className="jr-btn" onClick={onBack}>Back to results</button>
        </div>
      </main>
    );
  }
  const answer = session.answers.find((a) => a.questionId === q.id);
  const isLast = session.index >= questions.length - 1;
  return (
    <QuestionView
      key={q.id}
      report={report}
      q={q}
      index={session.index}
      total={questions.length}
      answeredCount={session.answers.length}
      answer={answer}
      isLast={isLast}
      onAnswer={onAnswer}
      onNext={isLast ? onFinish : onNext}
      onBack={onBack}
    />
  );
}

interface QuestionViewProps {
  report: CheckReport;
  q: Question;
  index: number;
  total: number;
  answeredCount: number;
  answer: DrillAnswer | undefined;
  isLast: boolean;
  onAnswer: (a: DrillAnswer) => void;
  onNext: () => void;
  onBack: () => void;
}

function QuestionView({ report, q, index, total, answer, isLast, onAnswer, onNext, onBack }: QuestionViewProps) {
  const [focusIdx, setFocusIdx] = useState<number>(answer ? answer.chosenIndex : 0);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const answered = answer !== undefined;

  useEffect(() => {
    // keep roving focus on the element that holds tabindex 0
    if (document.activeElement && optionRefs.current.includes(document.activeElement as HTMLButtonElement)) optionRefs.current[focusIdx]?.focus();
  }, [focusIdx]);

  const choose = (i: number): void => {
    if (answered) return;
    onAnswer({ questionId: q.id, chosenIndex: i as 0 | 1 | 2 | 3, correct: i === q.correctIndex });
  };

  const onKeyDown = (e: React.KeyboardEvent): void => {
    const n = q.options.length;
    let next = focusIdx;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = (focusIdx + 1) % n;
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = (focusIdx - 1 + n) % n;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = n - 1;
    else return;
    e.preventDefault();
    setFocusIdx(next);
    optionRefs.current[next]?.focus();
  };

  const correct = answered && answer.chosenIndex === q.correctIndex;
  return (
    <main className="jr-screen jr-drill">
      <p className="jr-progress-label">Question {index + 1} of {total}</p>
      <ol className="jr-progress" aria-label={`Progress: question ${index + 1} of ${total}`}>
        {Array.from({ length: total }, (_, i) => (
          <li key={i} data-state={i < index ? 'done' : i === index ? 'current' : 'pending'} />
        ))}
      </ol>
      <h1 id="q-prompt">{q.prompt}</h1>
      <p className="jr-muted">Difficulty: {q.difficulty}</p>
      <div role="radiogroup" aria-labelledby="q-prompt" className="jr-options" onKeyDown={onKeyDown}>
        {q.options.map((o, i) => {
          const isChosen = answered && answer.chosenIndex === i;
          const isRight = i === q.correctIndex;
          const state = !answered ? undefined : isRight ? 'correct' : isChosen ? 'wrong' : 'other';
          return (
            <button
              key={o}
              ref={(el) => { optionRefs.current[i] = el; }}
              type="button"
              role="radio"
              aria-checked={isChosen}
              aria-disabled={answered || undefined}
              tabIndex={i === focusIdx ? 0 : -1}
              className="jr-option"
              data-state={state}
              onClick={() => choose(i)}
              onFocus={() => setFocusIdx(i)}
            >
              <span className="jr-option__text">{o}</span>
              {answered && isRight ? <span className="jr-option__flag"><span aria-hidden="true">✓ </span>{isChosen ? 'Correct' : 'Correct answer'}</span> : null}
              {answered && isChosen && !isRight ? <span className="jr-option__flag"><span aria-hidden="true">✕ </span>Your answer (incorrect)</span> : null}
            </button>
          );
        })}
      </div>
      <div aria-live="polite" className="jr-feedback" data-state={answered ? (correct ? 'correct' : 'wrong') : undefined}>
        {answered ? (
          <>
            <p><strong>{correct ? 'Correct.' : 'Not quite.'}</strong> {!correct ? `The answer is "${q.options[q.correctIndex]}".` : null}</p>
            <p>{q.explanation}</p>
            <EvidenceLinks report={report} refs={q.evidence} />
          </>
        ) : null}
      </div>
      <div className="jr-actions">
        {answered ? (
          <button type="button" className="jr-btn jr-btn--primary" onClick={onNext}>{isLast ? 'See my score' : 'Next question'}</button>
        ) : null}
        <button type="button" className="jr-btn" onClick={onBack}>Back to results</button>
      </div>
    </main>
  );
}

function EvidenceLinks({ report, refs }: { report: CheckReport; refs: readonly FileRef[] }) {
  if (refs.length === 0) return null;
  return (
    <ul className="jr-evidence-list" aria-label="Files to open">
      {refs.map((r) => {
        const url = fileUrl(report.snapshot, r);
        const label = r.line ? `${r.path} line ${r.line}` : r.path;
        return (
          <li key={`${r.path}:${r.line ?? ''}`}>
            {url ? (
              <a href={url} target="_blank" rel="noopener noreferrer">{label}<span className="jr-sr-only"> (opens GitHub in a new tab)</span></a>
            ) : (
              <code>{label}</code>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function ResultView({ report, session, onBack, onRetry }: { report: CheckReport; session: DrillSession; onBack: () => void; onRetry?: () => void }) {
  const result = session.result;
  if (!result) return null;
  const categories = Object.entries(result.byCategory) as Array<[QuestionCategory, { correct: number; total: number }]>;
  return (
    <main className="jr-screen jr-drill jr-drill-result">
      <h1>Comprehension score: <span className="jr-score">{result.score}</span> / 100</h1>
      <p>{result.correctCount} of {result.total} answers correct.</p>
      {result.insufficientData ? (
        <p className="jr-note" role="note">
          This repository gave Judge-Ready only {result.total} usable fact{result.total === 1 ? '' : 's'} to ask about, so the drill is short and the
          score is a rough guide, not a verdict.
        </p>
      ) : null}
      {categories.length > 0 ? (
        <section className="jr-surface" aria-labelledby="cat-h">
          <h2 id="cat-h">By topic</h2>
          <ul className="jr-bars">
            {categories.map(([cat, v]) => {
              const label = CATEGORY_META[cat].label;
              return (
                <li key={cat}>
                  <span>{label}: {v.correct} of {v.total} correct</span>
                  <meter min={0} max={v.total} value={v.correct} aria-label={`${label}: ${v.correct} of ${v.total} correct`} />
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
      <section className="jr-surface" aria-labelledby="weak-h">
        <h2 id="weak-h">Review before you present</h2>
        {result.weakAreas.length === 0 ? (
          <p>You answered every question correctly. Keep practising the run-through out loud.</p>
        ) : (
          <ul className="jr-weak-list">
            {result.weakAreas.map((w) => (
              <li key={w.category} data-status="warn">
                <p><strong>{w.label}</strong> <span className="jr-muted">({STATUS_META.warn.word}: missed {w.missed} of {w.total})</span></p>
                <p>{w.tip}</p>
                <EvidenceLinks report={report} refs={w.evidence} />
              </li>
            ))}
          </ul>
        )}
      </section>
      <div className="jr-actions">
        {onRetry ? <button type="button" className="jr-btn jr-btn--primary" onClick={onRetry}>Try again</button> : null}
        <button type="button" className="jr-btn" onClick={onBack}>Back to results</button>
      </div>
    </main>
  );
}
