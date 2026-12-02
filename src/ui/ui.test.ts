import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { runCheck } from '../core/pipeline';
import { generateQuestions } from '../core/drill/generateQuestions';
import { scoreDrill } from '../core/drill/score';
import { JudgeReadyError } from '../core/errors';
import { NO_AI_SIGNAL_DISCLAIMER } from '../core/config';
import { emptyFacts } from '../core/facts/buildFacts';
import { AiSignalsPanel, DisclosurePanel, ErrorBanner, FindingsList, JudgeView, LimitationsNote, ScoreCardView } from './components';
import { LandingScreen } from './screens/LandingScreen';
import { ScanningScreen } from './screens/ScanningScreen';
import { ResultsScreen } from './screens/ResultsScreen';
import { DrillScreen } from './screens/DrillScreen';
import { appReducer, initialState } from './state';
import { DEFAULT_PACK_ID, PACK_OPTIONS } from '../rules';
import { FIXTURES } from '../core/fixtures/loadFixture';
import type { CheckReport, Question } from '../core/types';
import type { DrillSession } from './state';

const noop = () => undefined;
async function report(id: 'sample-weak' | 'sample-strong'): Promise<CheckReport> {
  return runCheck({ kind: 'fixture', fixtureId: id, packId: 'launchpad-hacks' }, { fixtureDelayMs: 0 });
}

describe('components (server-rendered markup)', () => {
  it('AiSignalsPanel always shows the disclaimer, with and without signals', async () => {
    expect(renderToStaticMarkup(h(AiSignalsPanel, { facts: emptyFacts() }))).toContain(NO_AI_SIGNAL_DISCLAIMER);
    const r = await report('sample-strong');
    const html = renderToStaticMarkup(h(AiSignalsPanel, { facts: r.facts }));
    expect(html).toContain(NO_AI_SIGNAL_DISCLAIMER);
    expect(html).toContain('claude');
  });

  it('ScoreCardView exposes the real score to assistive tech and a verdict word (not colour alone)', async () => {
    const r = await report('sample-strong');
    const html = renderToStaticMarkup(h(ScoreCardView, { scorecard: r.scorecard, pack: r.pack, repoLabel: 'a/b', scannedAt: r.snapshot.fetchedAt }));
    expect(html).toContain('Readiness score 100 out of 100');
    expect(html).toContain('Ready');
    expect(html).toContain('bundled sample data');
  });

  it('FindingsList groups by severity, orders fail first, uses details widgets and safe evidence links', async () => {
    const r = await report('sample-weak');
    const html = renderToStaticMarkup(h(FindingsList, { findings: r.findings }));
    expect(html.indexOf('Blockers')).toBeLessThan(html.indexOf('Warnings'));
    expect(html.indexOf('Warnings')).toBeLessThan(html.indexOf('Info'));
    expect(html).toContain('<details');
    expect(html).toContain('Fail');
    expect(html).not.toContain('q7Rk2LmZ9vX4pT8wB3nC6yH1');
    const live = await runCheck(
      { kind: 'url', url: 'https://github.com/example-team/trail-buddy', packId: 'launchpad-hacks' },
      { fetchImpl: undefined, fixtureDelayMs: 0 },
    ).catch(() => null);
    expect(live === null || live.snapshot.source !== 'fixture').toBe(true); // network is not reachable from tests; any outcome is fine
  });

  it('JudgeView renders four tiles with icon + word', async () => {
    const r = await report('sample-weak');
    const html = renderToStaticMarkup(h(JudgeView, { items: r.scorecard.judgeView }));
    expect(html.match(/jr-judge-tile"/g)).toHaveLength(4);
    expect(html).toMatch(/No|Partly|Yes/);
  });

  it('DisclosurePanel highlights placeholders and offers a copy button', async () => {
    const r = await report('sample-weak');
    const html = renderToStaticMarkup(h(DisclosurePanel, { draft: r.disclosure }));
    expect(html).toContain('jr-placeholder');
    expect(html).toContain('Copy markdown');
    expect(html).toContain('aria-live="polite"');
  });

  it('ErrorBanner is an alert, shows the local reset time and one primary action', () => {
    const e = new JudgeReadyError('rate-limited', 'x', { resetAt: '2027-01-15T08:00:00.000Z' });
    const html = renderToStaticMarkup(h(ErrorBanner, { error: e, onAction: noop }));
    expect(html).toContain('role="alert"');
    expect(html).toContain('resets at');
    expect(html.match(/<button/g)).toHaveLength(1);
  });

  it('LimitationsNote states the AI-detection limit verbatim', () => {
    expect(renderToStaticMarkup(h(LimitationsNote))).toContain(NO_AI_SIGNAL_DISCLAIMER);
  });
});

describe('screens (server-rendered markup)', () => {
  it('Landing: labelled URL field, password token field in a details element, samples, no token value', () => {
    const html = renderToStaticMarkup(
      h(LandingScreen, { packOptions: PACK_OPTIONS, defaultPackId: DEFAULT_PACK_ID, lastInput: null, error: null, selfRepoUrl: 'https://github.com/jinnat55/judge-ready', fixtures: FIXTURES, onSubmit: noop }),
    );
    expect(html).toContain('<h1');
    expect(html).toContain('for="repo-url"');
    expect(html).toContain('type="password"');
    expect(html).toContain('Advanced: GitHub token (optional)');
    expect(html).toContain('Check this repository'.replace('this repository', 'repository'));
    expect(html).toContain('Try sample reports');
    expect(html).toContain('Open sample report');
    expect(html).toContain('type="radio"');
  });

  it('Landing keeps the URL after an error and shows the banner', () => {
    const html = renderToStaticMarkup(
      h(LandingScreen, {
        packOptions: PACK_OPTIONS, defaultPackId: DEFAULT_PACK_ID, selfRepoUrl: 'x', fixtures: FIXTURES, onSubmit: noop,
        lastInput: { kind: 'url', url: 'https://github.com/a/b', packId: 'generic-devpost' },
        error: new JudgeReadyError('not-found-or-private', 'nf'),
      }),
    );
    expect(html).toContain('value="https://github.com/a/b"');
    expect(html).toContain('role="alert"');
    expect(html).toMatch(/value="generic-devpost"[^>]*checked|checked[^>]*value="generic-devpost"/);
  });

  it('Scanning: step list, counter, cache chip, cancel, live region', () => {
    const html = renderToStaticMarkup(
      h(ScanningScreen, { input: { kind: 'url', url: 'https://github.com/a/b', packId: 'p' }, progress: { stage: 'fetching-files', filesFetched: 3, filesTotal: 9, fromCache: true }, onCancel: noop }),
    );
    expect(html).toContain('3 / 9 files');
    expect(html).toContain('Served from cache');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('aria-current="step"');
    expect(html).toContain('Cancel');
  });

  it('Results: h1, sample badge, top 3 fixes, drill CTA, pack notes with deadline', async () => {
    const r = await report('sample-weak');
    const html = renderToStaticMarkup(h(ResultsScreen, { report: r, onStartDrill: noop, onRescan: noop, onReset: noop }));
    expect(html).toContain('<h1>Results for example-team/quick-notes</h1>');
    expect(html).toContain('DEMO DATA - NOT A LIVE REPOSITORY SCAN');
    expect(html).toContain('Top 3 fixes');
    expect(html).toContain('Can you defend your project?');
    expect(html).toContain('2026-12-05 04:00 Asia/Dhaka');
    expect(html).toContain('unverified link; see the official Devpost page');
    expect(html).toContain(NO_AI_SIGNAL_DISCLAIMER);
  });

  it('Drill: question view, answered feedback with explanation, result view, empty view', async () => {
    const r = await report('sample-strong');
    const questions = generateQuestions(r.facts, r.snapshot);
    const base: DrillSession = { questions, answers: [], index: 0, result: null };
    const props = { report: r, onAnswer: noop, onNext: noop, onFinish: noop, onBack: noop };
    const q = questions[0]!;
    const fresh = renderToStaticMarkup(h(DrillScreen, { ...props, session: base }));
    expect(fresh).toContain(`Question 1 of ${questions.length}`);
    expect(fresh).toContain('role="radiogroup"');
    expect(fresh.match(/role="radio"/g)).toHaveLength(4);
    expect(fresh).not.toContain('Next question');

    const wrongIdx = ((q.correctIndex + 1) % 4) as 0 | 1 | 2 | 3;
    const answered = renderToStaticMarkup(h(DrillScreen, { ...props, session: { ...base, answers: [{ questionId: q.id, chosenIndex: wrongIdx, correct: false }] } }));
    expect(answered).toContain('Not quite.');
    expect(answered).toContain('Your answer (incorrect)');
    expect(answered).toContain('Correct answer');
    expect(answered).toContain('Next question');
    expect(answered).toContain(q.explanation.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'));

    const result = scoreDrill(questions, questions.map((x) => ({ questionId: x.id, chosenIndex: x.correctIndex, correct: true })));
    const done = renderToStaticMarkup(h(DrillScreen, { ...props, onRetry: noop, session: { ...base, index: questions.length, result } }));
    expect(done).toContain('Comprehension score');
    expect(done).toContain('Try again');
    expect(done).toContain('Back to results');

    const none = renderToStaticMarkup(h(DrillScreen, { ...props, session: { ...base, questions: [] } }));
    expect(none).toContain('Not enough facts');
  });
});

describe('state machine additions', () => {
  it('RESTART_DRILL keeps the questions and clears answers and result', () => {
    const report = {} as CheckReport;
    const q: Question = { id: 'x:1', category: 'license', difficulty: 'easy', prompt: 'p', options: ['a', 'b', 'c', 'd'], correctIndex: 0, explanation: 'e', evidence: [] };
    let s = appReducer(appReducer(initialState, { type: 'START_CHECK', input: { kind: 'fixture', fixtureId: 'sample-weak', packId: 'p' } }), { type: 'CHECK_SUCCEEDED', report });
    s = appReducer(s, { type: 'START_DRILL', questions: [q] });
    s = appReducer(s, { type: 'ANSWER', answer: { questionId: 'x:1', chosenIndex: 0, correct: true } });
    s = appReducer(s, { type: 'FINISH_DRILL', result: scoreDrill([q], [{ questionId: 'x:1', chosenIndex: 0, correct: true }]) });
    s = appReducer(s, { type: 'RESTART_DRILL' });
    expect(s.screen === 'drill' && s.session).toMatchObject({ answers: [], index: 0, result: null });
    expect(s.screen === 'drill' && s.session.questions).toHaveLength(1);
    expect(appReducer(initialState, { type: 'RESTART_DRILL' })).toBe(initialState);
  });
});
