import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { runCheck } from '../core/pipeline';
import { generateQuestions } from '../core/drill/generateQuestions';
import { scoreDrill } from '../core/drill/score';
import { FindingsList } from './components';
import { ResultsScreen } from './screens/ResultsScreen';
import { DrillScreen, DRILL_HONESTY_NOTE } from './screens/DrillScreen';
import { generateQa, qaToMarkdown } from '../core/qa/generateQa';
import { buildMarkdownReport, buildSummaryLine } from '../core/report/markdown';
import type { CheckReport, Finding } from '../core/types';

const ROOT = join(__dirname, '..', '..');
const noop = () => undefined;
const report = (id: 'sample-weak' | 'sample-strong'): Promise<CheckReport> =>
  runCheck({ kind: 'fixture', fixtureId: id, packId: 'launchpad-hacks' }, { fixtureDelayMs: 0 });

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}
/** Every user-facing source: UI, rule packs, analyzers' messages, config strings, docs, README, index.html. */
const USER_FACING = [
  ...walk(join(ROOT, 'src')).filter((p) => /\.(tsx?|json|css)$/.test(p) && !/\.test\.ts$/.test(p) && !/fixtures/.test(p)),
  ...walk(join(ROOT, 'docs')),
  join(ROOT, 'README.md'),
  join(ROOT, 'index.html'),
];

const BANNED: ReadonlyArray<[RegExp, string]> = [
    [/judge(?:'s)? score/i, 'never call the readiness number a judge score'],
    [/ensures? compliance/i, 'the tool checks selected requirements; it does not ensure compliance'],
    [/guarantees? (?:that )?(?:you|your|compliance|eligibility|a win)/i, 'no guarantees'],
    [/\b(?:100%|fully) compliant\b/i, 'no compliance claims'],
    [/overall score|combined score|total score/i, 'readiness and comprehension are never merged'],
];

describe('honest wording', () => {
  it.each(BANNED)('no user-facing text matches %s', (re) => {
    const hits = USER_FACING.filter((p) => re.test(readFileSync(p, 'utf8'))).map((p) => p.replace(ROOT, ''));
    expect(hits).toEqual([]);
  });

  it('uses the agreed descriptions for the snapshot, secrets, event window and dependency checks', async () => {
    const r = await report('sample-weak');
    const html = renderToStaticMarkup(h(ResultsScreen, { report: r, onStartDrill: noop, onRescan: noop, onReset: noop }));
    for (const phrase of [
      'Repository readiness snapshot',
      'Checks selected repository-level requirements',
      'Flags patterns resembling common secrets',
      'Reports available commit-timeline evidence',
      'Checks declared dependencies in supported manifests',
    ]) expect(html).toContain(phrase);
  });

  it('readiness and comprehension stay separate metrics', async () => {
    const r = await report('sample-strong');
    const results = renderToStaticMarkup(h(ResultsScreen, { report: r, onStartDrill: noop, onRescan: noop, onReset: noop }));
    expect(results).not.toContain('Comprehension score');
    const qs = generateQuestions(r.facts, r.snapshot);
    const result = scoreDrill(qs, qs.map((q) => ({ questionId: q.id, chosenIndex: q.correctIndex, correct: true })));
    const drill = renderToStaticMarkup(h(DrillScreen, {
      report: r, session: { questions: qs, answers: [], index: qs.length, result }, onAnswer: noop, onNext: noop, onFinish: noop, onBack: noop,
    }));
    expect(drill).toContain('Comprehension score');
    expect(drill).not.toContain('Readiness score');
    expect(drill).toContain(DRILL_HONESTY_NOTE.replace(/'/g, '&#x27;'));
  });
});

describe('honest wording in generated strings (report, summary line, Q&A, custom pack text)', () => {
  it.each(['sample-weak', 'sample-strong'] as const)('%s exports contain no banned phrase', async (id) => {
    const r = await report(id);
    const qa = generateQa(r.facts, r.snapshot, r.pack);
    const texts = [buildMarkdownReport(r, { qa, generatedOn: '2026-12-03' }), buildSummaryLine(r, '2026-12-03'), qaToMarkdown(qa)];
    for (const t of texts) for (const [re] of BANNED) expect(re.test(t), String(re)).toBe(false);
  });
  it('never claims a judge score or a guarantee in the summary line', async () => {
    const line = buildSummaryLine(await report('sample-strong'), '2026-12-03');
    expect(line).toContain('Heuristic; not an eligibility guarantee.');
  });
});

describe('findings rendering', () => {
  const base: Finding = {
    ruleId: 'x-rule', title: 'X', severity: 'blocker', status: 'unknown', message: 'Could not be checked.', evidence: [],
    description: 'What X checks.', lookedIn: ['README.md'], fixHint: 'Do the thing.', whyItMatters: 'w', sourceNote: 's',
  };
  it('UNKNOWN is shown as unknown (never as pass), with rule id, where it looked and the fix', () => {
    const html = renderToStaticMarkup(h(FindingsList, { findings: [base] }));
    expect(html).toContain('Unknown');
    expect(html).not.toMatch(/>Pass</);
    expect(html).toContain('x-rule');
    expect(html).toContain('Looked in: README.md');
    expect(html).toContain('Do the thing.');
  });
  it('a finding with file evidence names the file in the summary row', () => {
    const html = renderToStaticMarkup(h(FindingsList, { findings: [{ ...base, status: 'fail', evidence: [{ label: 'app.py line 3', path: 'app.py', line: 3 }] }] }));
    expect(html).toContain('Found in: app.py line 3');
  });
});

describe('demo data banner', () => {
  it('sample results and the sample drill carry the banner; a live report does not', async () => {
    const r = await report('sample-weak');
    const BANNER = 'DEMO DATA - NOT A LIVE REPOSITORY SCAN';
    expect(renderToStaticMarkup(h(ResultsScreen, { report: r, onStartDrill: noop, onRescan: noop, onReset: noop }))).toContain(BANNER);
    const qs = generateQuestions(r.facts, r.snapshot);
    const drill = renderToStaticMarkup(h(DrillScreen, { report: r, session: { questions: qs, answers: [], index: 0, result: null }, onAnswer: noop, onNext: noop, onFinish: noop, onBack: noop }));
    expect(drill).toContain(BANNER);
    const live: CheckReport = { ...r, snapshot: { ...r.snapshot, source: 'github' } };
    expect(renderToStaticMarkup(h(ResultsScreen, { report: live, onStartDrill: noop, onRescan: noop, onReset: noop }))).not.toContain(BANNER);
  });
});

describe('privacy claims', () => {
  const code = walk(join(ROOT, 'src')).filter((p) => /\.(tsx?|css)$/.test(p) && !/\.test\.ts$/.test(p));
  it('no persistent browser storage, cookies or analytics in the app code', () => {
    for (const p of code.filter((x) => !x.endsWith('drill/pools.ts'))) { // pools.ts only holds quiz answer text ("From browser localStorage")
      const text = readFileSync(p, 'utf8');
      expect(text, p).not.toMatch(/localStorage|indexedDB|document\.cookie|sessionStorage\.setItem|navigator\.sendBeacon|gtag\(|googletagmanager|plausible|posthog/);
    }
  });
  it('the only hosts the app can contact are api.github.com and raw.githubusercontent.com (fonts are bundled)', () => {
    const hosts = new Set<string>();
    for (const p of code) {
      for (const m of readFileSync(p, 'utf8').matchAll(/\b(?:fetch|url)\(\s*['"`](https?:\/\/[^'"`/]+)/g)) hosts.add(m[1] as string);
    }
    expect([...hosts].filter((u) => !/^https:\/\/(api\.github\.com|raw\.githubusercontent\.com)$/.test(u))).toEqual([]);
    const css = code.filter((p) => p.endsWith('.css')).map((p) => readFileSync(p, 'utf8')).join('\n');
    expect(css).not.toMatch(/@import\s+url\(\s*['"]?https?:|url\(\s*['"]?https?:/);
    expect(readFileSync(join(ROOT, 'index.html'), 'utf8')).not.toMatch(/<(link|script)[^>]+https?:\/\//);
  });
});
