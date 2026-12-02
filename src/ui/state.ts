import type { CheckInput, CheckReport, DrillAnswer, DrillResult, Question, ScanProgress } from '../core/types';
import type { JudgeReadyError } from '../core/errors';

/**
 * App routing as a finite state machine. FULLY IMPLEMENTED (final). No router library.
 *
 *   landing --START_CHECK--> scanning --CHECK_SUCCEEDED--> results --START_DRILL--> drill
 *      ^                        |  \--CHECK_FAILED--> landing(error)              |  ANSWER / NEXT
 *      |                        \--CANCEL--> landing                              |  FINISH_DRILL -> drill(result set)
 *      \----------------------------- RESET (from any) ---------------------------+  BACK_TO_RESULTS -> results
 *
 * Invariants: the GitHub token is NEVER stored in state (START_CHECK strips it; App keeps it in a ref for the
 * duration of the scan only). Unknown transitions return the same state object (no-op).
 */
export type Screen = 'landing' | 'scanning' | 'results' | 'drill';

/** Input as stored in state: token always removed. */
export type SafeCheckInput = Omit<Extract<CheckInput, { kind: 'url' }>, 'token'> | Extract<CheckInput, { kind: 'fixture' }>;

export interface DrillSession {
  questions: Question[];
  answers: DrillAnswer[];
  /** Index of the current question; equals questions.length when all are answered. */
  index: number;
  /** Set by FINISH_DRILL. */
  result: DrillResult | null;
}

export type AppState =
  | { screen: 'landing'; error: JudgeReadyError | null; lastInput: SafeCheckInput | null }
  | { screen: 'scanning'; input: SafeCheckInput; progress: ScanProgress }
  | { screen: 'results'; report: CheckReport }
  | { screen: 'drill'; report: CheckReport; session: DrillSession };

export type AppAction =
  | { type: 'START_CHECK'; input: CheckInput }
  | { type: 'PROGRESS'; progress: ScanProgress }
  | { type: 'CHECK_SUCCEEDED'; report: CheckReport }
  | { type: 'CHECK_FAILED'; error: JudgeReadyError }
  | { type: 'CANCEL' }
  | { type: 'START_DRILL'; questions: Question[] }
  | { type: 'ANSWER'; answer: DrillAnswer }
  | { type: 'NEXT_QUESTION' }
  | { type: 'FINISH_DRILL'; result: DrillResult }
  | { type: 'RESTART_DRILL' }
  | { type: 'BACK_TO_RESULTS' }
  | { type: 'RESET' };

export const initialState: AppState = { screen: 'landing', error: null, lastInput: null };

export function stripToken(input: CheckInput): SafeCheckInput {
  if (input.kind === 'url') {
    const { token: _token, ...rest } = input;
    return rest;
  }
  return input;
}

export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'RESET':
      return initialState;
    case 'START_CHECK':
      if (state.screen === 'scanning') return state;
      return { screen: 'scanning', input: stripToken(action.input), progress: { stage: 'resolving' } };
    case 'PROGRESS':
      return state.screen === 'scanning' ? { ...state, progress: action.progress } : state;
    case 'CHECK_SUCCEEDED':
      return state.screen === 'scanning' ? { screen: 'results', report: action.report } : state;
    case 'CHECK_FAILED':
      return state.screen === 'scanning' ? { screen: 'landing', error: action.error, lastInput: state.input } : state;
    case 'CANCEL':
      return state.screen === 'scanning' ? { screen: 'landing', error: null, lastInput: state.input } : state;
    case 'START_DRILL':
      return state.screen === 'results'
        ? { screen: 'drill', report: state.report, session: { questions: action.questions, answers: [], index: 0, result: null } }
        : state;
    case 'ANSWER': {
      if (state.screen !== 'drill' || state.session.result) return state;
      const answers = [...state.session.answers.filter((a) => a.questionId !== action.answer.questionId), action.answer];
      return { ...state, session: { ...state.session, answers } };
    }
    case 'NEXT_QUESTION':
      if (state.screen !== 'drill') return state;
      return { ...state, session: { ...state.session, index: Math.min(state.session.index + 1, state.session.questions.length) } };
    case 'FINISH_DRILL':
      return state.screen === 'drill' ? { ...state, session: { ...state.session, result: action.result } } : state;
    case 'RESTART_DRILL':
      // same questions (deterministic seed), fresh answers
      return state.screen === 'drill' ? { ...state, session: { questions: state.session.questions, answers: [], index: 0, result: null } } : state;
    case 'BACK_TO_RESULTS':
      return state.screen === 'drill' ? { screen: 'results', report: state.report } : state;
    default:
      return state;
  }
}
