import { useEffect, useRef, useState } from 'react';
import type { CheckReport, DrillAnswer, FileRef, Question, QuestionCategory } from '../../core/types';
import { CATEGORY_META } from '../../core/drill/pools';
import type { DrillSession } from '../state';
import { fileUrl } from '../links';
import { BrandMark, DemoDataBanner, Dial, Icon, StatusBadge, ThemeToggle } from '../components';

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

/** Shown on every drill view: the drill measures recall of repository facts, nothing more. */
export const DRILL_HONESTY_NOTE =
  'A correct score does not prove full understanding of the code. It only shows you can recall facts a judge is likely to ask about.';

const LETTERS = ['A', 'B', 'C', 'D'] as const;

/**
 * Screen 4. One question at a time: source file(s), prompt, 4 options as a radiogroup (arrow keys move focus,
 * Enter/Space answers), after answering: correct/incorrect feedback + explanation + file links; "Next".
 * When session.result is set: Comprehension score (separate from readiness), per-topic bars, weak areas with tips,
 * "insufficient data" note when result.insufficientData, buttons "Try again" and "Back to results".
 * If questions.length === 0: explain the repo has too few detectable facts and go back.
 */
export function DrillScreen({ report, session, onAnswer, onNext, onFinish, onBack, onRetry }: DrillScreenProps) {
  const { questions, result } = session;
  const isSample = report.snapshot.source === 'fixture';
  const repoLabel = `${report.snapshot.repo.owner}/${report.snapshot.repo.repo}`;
  const top = (
    <>
      <header className="jr-topbar">
        <BrandMark compact />
        <div className="jr-topbar__actions">
          <button type="button" className="jr-btn jr-btn--quiet" onClick={onBack}><Icon name="arrow-left" />Back to results</button>
        </div>
        <ThemeToggle />
      </header>
      {isSample ? <DemoDataBanner /> : null}
    </>
  );

  if (result) return <ResultView report={report} session={session} top={top} onBack={onBack} onRetry={onRetry} />;

  if (questions.length === 0) {
    return (
      <main className="jr-screen jr-drill">
        {top}
        <div className="jr-plate jr-qcard">
          <div className="jr-plate__inner">
            <h1 className="jr-qcard__prompt">Not enough facts to quiz you</h1>
            <p className="jr-lede">
              Judge-Ready could not detect enough about {repoLabel} (entry point, framework, dependencies, settings) to write honest
              questions, and it will not make up filler. Add a README with run commands and a dependency manifest, then check again.
            </p>
            <p><button type="button" className="jr-btn jr-btn--primary" onClick={onBack}>Back to results</button></p>
          </div>
        </div>
      </main>
    );
  }

  const q = questions[session.index];
  if (!q) {
    return (
      <main className="jr-screen jr-drill">
        {top}
        <div className="jr-plate jr-qcard">
          <div className="jr-plate__inner">
            <h1 className="jr-qcard__prompt">All questions answered</h1>
            <div className="jr-actions">
              <button type="button" className="jr-btn jr-btn--primary" onClick={onFinish}>See my score</button>
              <button type="button" className="jr-btn" onClick={onBack}>Back to results</button>
            </div>
          </div>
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
      top={top}
      q={q}
      index={session.index}
      total={questions.length}
      answers={session.answers}
      questions={questions}
      answer={answer}
      isLast={isLast}
      onAnswer={onAnswer}
      onNext={isLast ? onFinish : onNext}
    />
  );
}

interface QuestionViewProps {
  report: CheckReport;
  top: React.ReactNode;
  q: Question;
  index: number;
  total: number;
  answers: DrillAnswer[];
  questions: Question[];
  answer: DrillAnswer | undefined;
  isLast: boolean;
  onAnswer: (a: DrillAnswer) => void;
  onNext: () => void;
}

function QuestionView({ report, top, q, index, total, answers, questions, answer, isLast, onAnswer, onNext }: QuestionViewProps) {
  const [focusIdx, setFocusIdx] = useState<number>(answer ? answer.chosenIndex : 0);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const nextRef = useRef<HTMLButtonElement | null>(null);
  const answered = answer !== undefined;

  useEffect(() => {
    // keep roving focus on the element that holds tabindex 0
    if (document.activeElement && optionRefs.current.includes(document.activeElement as HTMLButtonElement)) optionRefs.current[focusIdx]?.focus();
  }, [focusIdx]);

  const choose = (i: number): void => {
    if (answered) return;
    onAnswer({ questionId: q.id, chosenIndex: i as 0 | 1 | 2 | 3, correct: i === q.correctIndex });
    // after the feedback renders, move focus to the "Next" button so keyboard users continue in one key press
    setTimeout(() => nextRef.current?.focus(), 0);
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
  const sources = [...new Set(q.evidence.map((r) => r.path))];
  return (
    <main className="jr-screen jr-drill">
      {top}
      <div className="jr-drill-head">
        <p className="jr-progress-label">Question {index + 1} of {total}</p>
        <ol className="jr-progress" aria-label={`Progress: question ${index + 1} of ${total}`}>
          {questions.map((x, i) => {
            const a = answers.find((y) => y.questionId === x.id);
            const state = a ? (a.correct ? 'right' : 'wrong') : i === index ? 'current' : i < index ? 'done' : 'pending';
            return <li key={x.id} data-state={state} />;
          })}
        </ol>
      </div>
      <div className="jr-plate jr-qcard" key={q.id}>
        <div className="jr-plate__inner">
          <p className="jr-qcard__meta">
            <span className="jr-chip">{CATEGORY_META[q.category].label}</span>
            <span className="jr-chip jr-chip--quiet">Difficulty: {q.difficulty}</span>
          </p>
          <h1 id="q-prompt" className="jr-qcard__prompt">{q.prompt}</h1>
          <p className="jr-qcard__source">
            <Icon name="file" />Source:{' '}
            {sources.length > 0 ? sources.map((p, i) => <span key={p}>{i > 0 ? ', ' : ''}<code>{p}</code></span>) : <span>the repository file tree</span>}
          </p>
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
                  <span className="jr-keycap" aria-hidden="true">{LETTERS[i]}</span>
                  <span className="jr-option__text">{o}</span>
                  {answered && isRight ? <span className="jr-option__flag"><StatusBadge status="pass" size="sm" caps={false} word={isChosen ? 'Correct' : 'Correct answer'} /></span> : null}
                  {answered && isChosen && !isRight ? <span className="jr-option__flag"><StatusBadge status="fail" size="sm" caps={false} word="Your answer (incorrect)" /></span> : null}
                </button>
              );
            })}
          </div>
          <div aria-live="polite" className="jr-feedback" data-state={answered ? (correct ? 'correct' : 'wrong') : undefined}>
            {answered ? (
              <>
                <p className="jr-feedback__verdict"><strong>{correct ? 'Correct.' : 'Not quite.'}</strong> {!correct ? `The answer is "${q.options[q.correctIndex]}".` : null}</p>
                <p>{withInlineCode(q.explanation)}</p>
                <EvidenceLinks report={report} refs={q.evidence} label={correct ? 'Where this comes from' : 'Open this file to review'} />
              </>
            ) : null}
          </div>
          <div className="jr-actions">
            {answered ? (
              <button ref={nextRef} type="button" className="jr-btn jr-btn--primary" onClick={onNext}>{isLast ? 'See my score' : 'Next question'}</button>
            ) : (
              <p className="jr-help">Use the arrow keys to move between answers and Enter to choose.</p>
            )}
          </div>
        </div>
      </div>
      <p className="jr-help jr-drill-note">{DRILL_HONESTY_NOTE}</p>
    </main>
  );
}

/** Renders `backtick` spans in generated explanations as <code> instead of showing raw backticks. */
function withInlineCode(text: string): React.ReactNode[] {
  return text.split(/(`[^`]+`)/g).map((part, i) => (/^`[^`]+`$/.test(part) ? <code key={i}>{part.slice(1, -1)}</code> : part));
}

function EvidenceLinks({ report, refs, label = 'Files to open' }: { report: CheckReport; refs: readonly FileRef[]; label?: string }) {
  if (refs.length === 0) return null;
  return (
    <div className="jr-filelinks">
      <p className="jr-filelinks__label">{label}</p>
      <ul className="jr-evidence-list" aria-label={label}>
        {refs.map((r) => {
          const url = fileUrl(report.snapshot, r);
          const text = r.line ? `${r.path} line ${r.line}` : r.path;
          return (
            <li key={`${r.path}:${r.line ?? ''}`} className="jr-evidence">
              <Icon name="file" className="jr-evidence__icon" />
              {url ? (
                <a href={url} target="_blank" rel="noopener noreferrer">{text}<span className="jr-sr-only"> (opens GitHub in a new tab)</span></a>
              ) : (
                <code>{text}</code>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ResultView({ report, session, top, onBack, onRetry }: { report: CheckReport; session: DrillSession; top: React.ReactNode; onBack: () => void; onRetry?: () => void }) {
  const result = session.result;
  if (!result) return null;
  const categories = Object.entries(result.byCategory) as Array<[QuestionCategory, { correct: number; total: number }]>;
  const status = result.score >= 80 ? 'pass' : result.score >= 50 ? 'warn' : 'fail';
  return (
    <main className="jr-screen jr-drill jr-drill-result">
      {top}
      <div className="jr-hero-grid jr-hero-grid--drill">
        <section className="jr-plate jr-scorecard" aria-labelledby="comp-h" data-status={status}>
          <div className="jr-plate__inner">
            <h1 id="comp-h" className="jr-scorecard__title">Comprehension score</h1>
            <p className="jr-scorecard__sub">{result.correctCount} of {result.total} answers correct. Separate from the readiness snapshot.</p>
            <Dial value={result.score} status={status} caption="out of 100" label={`Comprehension score ${result.score} out of 100`} />
            <p className="jr-scorecard__how">{DRILL_HONESTY_NOTE}</p>
            {result.insufficientData ? (
              <p className="jr-note" role="note">
                This repository gave Judge-Ready only {result.total} usable fact{result.total === 1 ? '' : 's'} to ask about, so the drill is short and the
                score is a rough guide, not a verdict.
              </p>
            ) : null}
          </div>
        </section>
        {categories.length > 0 ? (
          <section className="jr-panel" aria-labelledby="cat-h">
            <div className="jr-panel__head"><h2 id="cat-h">By topic</h2></div>
            <ul className="jr-bars">
              {categories.map(([cat, v]) => {
                const label = CATEGORY_META[cat].label;
                const pct = v.total === 0 ? 0 : Math.round((100 * v.correct) / v.total);
                return (
                  <li key={cat} className="jr-bar" data-status={pct === 100 ? 'pass' : pct === 0 ? 'fail' : 'warn'}>
                    <span className="jr-bar__label">{label}</span>
                    <span className="jr-bar__value">{v.correct} of {v.total} correct</span>
                    <span className="jr-bar__track" role="img" aria-label={`${label}: ${v.correct} of ${v.total} correct`}>
                      <span className="jr-bar__fill" style={{ width: `${pct}%` }} />
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}
      </div>
      <section className="jr-panel" aria-labelledby="weak-h">
        <div className="jr-panel__head"><h2 id="weak-h">Review before you present</h2></div>
        {result.weakAreas.length === 0 ? (
          <p className="jr-empty">You answered every question correctly. Keep practising the run-through out loud.</p>
        ) : (
          <ul className="jr-weak-list">
            {result.weakAreas.map((w) => (
              <li key={w.category} data-status="warn" className="jr-weak">
                <p className="jr-weak__title"><StatusBadge status="warn" size="sm" caps={false} word={`Missed ${w.missed} of ${w.total}`} /> {w.label}</p>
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
