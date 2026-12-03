import { useCallback, useEffect, useReducer, useRef } from 'react';
import { appReducer, initialState, type AppState } from './state';
import { LandingScreen } from './screens/LandingScreen';
import { ScanningScreen } from './screens/ScanningScreen';
import { ResultsScreen } from './screens/ResultsScreen';
import { DrillScreen } from './screens/DrillScreen';
import { runCheck } from '../core/pipeline';
import { generateQuestions } from '../core/drill/generateQuestions';
import { scoreDrill } from '../core/drill/score';
import { isJudgeReadyError, JudgeReadyError } from '../core/errors';
import { SELF_REPO_URL } from '../core/config';
import { DEFAULT_PACK_ID, PACK_OPTIONS } from '../rules';
import { FIXTURES } from '../core/fixtures/loadFixture';
import type { CheckInput, FixtureId } from '../core/types';
import { SiteFooter } from './components';
import { getComparison, recordCheck, recordDrill } from '../core/compare/store';
import { purgeLegacySessionEntries } from '../core/github/cache';

/**
 * Root component: owns the state machine and the only side effects (scan, drill generation/scoring).
 * The GitHub token lives ONLY in `tokenRef` while a scan runs and is cleared afterwards.
 * On every screen change (and every drill question) focus moves to the new <h1> and document.title is updated.
 * "Check again" reuses the last input (the token must be re-entered; it is never kept).
 */
export function App() {
  const [state, dispatch] = useReducer(appReducer, initialState);
  const abortRef = useRef<AbortController | null>(null);
  const tokenRef = useRef<string | undefined>(undefined);

  const start = useCallback((input: CheckInput) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    tokenRef.current = input.kind === 'url' ? input.token : undefined;
    dispatch({ type: 'START_CHECK', input });
    runCheck(input, { signal: ctrl.signal, fixtureDelayMs: 220, onProgress: (progress) => dispatch({ type: 'PROGRESS', progress }) })
      .then((report) => {
        recordCheck(report);
        dispatch({ type: 'CHECK_SUCCEEDED', report });
      })
      .catch((e: unknown) => {
        if (ctrl.signal.aborted) return;
        const err = isJudgeReadyError(e) ? e : new JudgeReadyError('github-error', e instanceof Error ? e.message : String(e));
        dispatch({ type: 'CHECK_FAILED', error: err });
      })
      .finally(() => { tokenRef.current = undefined; });
  }, []);

  // One-time: drop raw snapshots an older build may have left in sessionStorage; open a sample from a #sample-weak /
  // #sample-strong link (handy for judges and for the demo video; works offline).
  useEffect(() => {
    purgeLegacySessionEntries();
    const openFromHash = (): void => {
      const hash = window.location.hash.replace(/^#/, '');
      if (hash in FIXTURES) start({ kind: 'fixture', fixtureId: hash as FixtureId, packId: DEFAULT_PACK_ID });
    };
    openFromHash();
    window.addEventListener('hashchange', openFromHash);
    return () => window.removeEventListener('hashchange', openFromHash);
  }, [start]);

  const focusKey =
    state.screen === 'drill' ? `drill:${state.session.result ? 'result' : state.session.index}` : state.screen === 'landing' ? `landing:${state.error?.code ?? ''}` : state.screen;
  useEffect(() => {
    document.title = titleFor(state);
    // After a failed scan, focus the error (it sits inside the form, below the hero on small screens); otherwise the h1.
    const target = document.querySelector<HTMLElement>(state.screen === 'landing' && state.error ? '#scan-error' : 'main h1');
    if (target) {
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
      // The error sits inside the form, so bring it into view; otherwise start each screen at the top (the scenery and the
      // header are part of the first view).
      if (state.screen === 'landing' && state.error) target.scrollIntoView({ block: 'center' });
      else window.scrollTo({ top: 0, left: 0 });
    }
    // re-run only when the screen or question changes (not on every progress tick)
  }, [focusKey]);

  return (
    <>
      {renderScreen()}
      <SiteFooter />
    </>
  );

  function renderScreen() {
  switch (state.screen) {
    case 'landing':
      return (
        <LandingScreen packOptions={PACK_OPTIONS} defaultPackId={DEFAULT_PACK_ID} lastInput={state.lastInput} error={state.error}
          selfRepoUrl={SELF_REPO_URL} fixtures={FIXTURES} onSubmit={start} />
      );
    case 'scanning':
      return <ScanningScreen input={state.input} progress={state.progress} onCancel={() => { abortRef.current?.abort(); dispatch({ type: 'CANCEL' }); }} />;
    case 'results':
      return (
        <ResultsScreen report={state.report}
          onStartDrill={() => dispatch({ type: 'START_DRILL', questions: generateQuestions(state.report.facts, state.report.snapshot) })}
          since={getComparison(state.report)} onRescan={() => start(state.report.input)} onReset={() => dispatch({ type: 'RESET' })} />
      );
    case 'drill':
      return (
        <DrillScreen report={state.report} session={state.session}
          onAnswer={(answer) => dispatch({ type: 'ANSWER', answer })}
          onNext={() => dispatch({ type: 'NEXT_QUESTION' })}
          onFinish={() => {
            const result = scoreDrill(state.session.questions, state.session.answers);
            if (!result.insufficientData) recordDrill(state.report, result.score);
            dispatch({ type: 'FINISH_DRILL', result });
          }}
          onBack={() => dispatch({ type: 'BACK_TO_RESULTS' })}
          onRetry={() => dispatch({ type: 'RESTART_DRILL' })} />
      );
  }
  }
}

const BASE_TITLE = 'Judge-Ready';

function titleFor(state: AppState): string {
  switch (state.screen) {
    case 'landing':
      return `${BASE_TITLE}: see your repo through a judge's eyes`;
    case 'scanning':
      return `Checking ${state.input.kind === 'url' ? 'repository' : 'sample'}... | ${BASE_TITLE}`;
    case 'results':
      return `Results for ${state.report.snapshot.repo.owner}/${state.report.snapshot.repo.repo} | ${BASE_TITLE}`;
    case 'drill':
      return state.session.result
        ? `Comprehension score | ${BASE_TITLE}`
        : `Question ${Math.min(state.session.index + 1, Math.max(1, state.session.questions.length))} of ${state.session.questions.length} | ${BASE_TITLE}`;
  }
}
