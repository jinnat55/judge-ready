import { useCallback, useReducer, useRef } from 'react';
import { appReducer, initialState } from './state';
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
import type { CheckInput } from '../core/types';

/**
 * Root component: owns the state machine and the only side effects (scan, drill generation/scoring).
 * The GitHub token lives ONLY in `tokenRef` while a scan runs and is cleared afterwards.
 * TODO(sonnet): focus management on screen change (move focus to the new screen's <h1>), document.title per screen,
 * "Check again" reuse of last input (token must be re-entered; never kept).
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
    runCheck(input, { signal: ctrl.signal, onProgress: (progress) => dispatch({ type: 'PROGRESS', progress }) })
      .then((report) => dispatch({ type: 'CHECK_SUCCEEDED', report }))
      .catch((e: unknown) => {
        if (ctrl.signal.aborted) return;
        const err = isJudgeReadyError(e) ? e : new JudgeReadyError('github-error', e instanceof Error ? e.message : String(e));
        dispatch({ type: 'CHECK_FAILED', error: err });
      })
      .finally(() => { tokenRef.current = undefined; });
  }, []);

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
          onRescan={() => start(state.report.input)} onReset={() => dispatch({ type: 'RESET' })} />
      );
    case 'drill':
      return (
        <DrillScreen report={state.report} session={state.session}
          onAnswer={(answer) => dispatch({ type: 'ANSWER', answer })}
          onNext={() => dispatch({ type: 'NEXT_QUESTION' })}
          onFinish={() => dispatch({ type: 'FINISH_DRILL', result: scoreDrill(state.session.questions, state.session.answers) })}
          onBack={() => dispatch({ type: 'BACK_TO_RESULTS' })} />
      );
  }
}
