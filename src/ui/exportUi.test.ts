import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { runCheck } from '../core/pipeline';
import { generateQa } from '../core/qa/generateQa';
import { ResultsScreen } from './screens/ResultsScreen';
import { QaPrepPanel } from './components/QaPrep';
import { ReportToolbar } from './components/ReportToolbar';
import { SincePanel } from './components/SincePanel';
import { diffRuns, summarizeReport, type RunSummary } from '../core/compare/diff';
import type { CheckReport } from '../core/types';

const noop = () => undefined;
const run = (id: 'sample-weak' | 'sample-strong'): Promise<CheckReport> =>
  runCheck({ kind: 'fixture', fixtureId: id, packId: 'launchpad-hacks' }, { fixtureDelayMs: 0 });
const BANNER = 'DEMO DATA - NOT A LIVE REPOSITORY SCAN';
const ID = (s: string): string => s.replace(/'/g, '&#x27;');

describe.each(['sample-weak', 'sample-strong'] as const)('Results screen new sections (%s)', (id) => {
  it('shows the toolbar, Q&A prep with nav link, and keeps the demo banner', async () => {
    const r = await run(id);
    const html = renderToStaticMarkup(h(ResultsScreen, { report: r, onStartDrill: noop, onRescan: noop, onReset: noop }));
    expect(html).toContain(BANNER);
    expect(html).toContain('Download report (Markdown)');
    expect(html).toContain('Copy summary line');
    expect(html).toContain('Print / save as PDF');
    expect(html).toContain('href="#qa-prep"');
    expect(html).toContain('id="qa-prep"');
    expect(html).toContain('Judge Q&amp;A prep');
    expect(html).toContain('Copy all as Markdown');
    expect(html).toContain('<details');
    expect(html).not.toContain('Since your last check');
    expect(html).not.toContain('q7Rk2LmZ9vX4pT8wB3nC6yH1');
  });
  it('lists every generated question in the page', async () => {
    const r = await run(id);
    const html = renderToStaticMarkup(h(QaPrepPanel, { items: generateQa(r.facts, r.snapshot, r.pack) }));
    const text = html.replace(/<[^>]+>/g, '').replace(/&#x27;/g, "'").replace(/&amp;/g, '&');
    for (const q of generateQa(r.facts, r.snapshot, r.pack)) expect(text).toContain(q.question.replace(/`/g, ''));
  });
});

describe('Q&A panel and toolbar edge cases', () => {
  it('an empty list shows an honest empty state and no copy button', () => {
    const html = renderToStaticMarkup(h(QaPrepPanel, { items: [] }));
    expect(html).toContain('Not enough repository facts');
    expect(html).not.toContain('Copy all as Markdown');
  });
  it('the toolbar renders accessible labelled controls', async () => {
    const r = await run('sample-strong');
    const html = renderToStaticMarkup(h(ReportToolbar, { report: r }));
    expect(html).toContain('aria-label="Export this report"');
    expect(html.match(/<button/g)?.length).toBeGreaterThanOrEqual(3);
  });
});

describe('Since your last check panel', () => {
  it('is hidden without a previous result and shown with one', async () => {
    const r = await run('sample-weak');
    expect(renderToStaticMarkup(h(SincePanel, { diff: null }))).toBe('');
    const prev = summarizeReport(r);
    const cur: RunSummary = { ...prev, readiness: prev.readiness + 8, rules: { ...prev.rules, 'x-new': 'fail' } };
    const flipped = Object.keys(prev.rules)[0] as string;
    prev.rules[flipped] = 'fail';
    cur.rules[flipped] = 'pass';
    const html = renderToStaticMarkup(h(SincePanel, { diff: diffRuns({ ...prev, drillScore: 50 }, { ...cur, drillScore: 70 }) }));
    expect(html).toContain('Since your last check');
    expect(html).toContain('+8 points');
    expect(html).toContain('Newly passing (1)');
    expect(html).toContain('+20 points');
    const shown = renderToStaticMarkup(h(ResultsScreen, { report: r, since: diffRuns(prev, cur), onStartDrill: noop, onRescan: noop, onReset: noop }));
    expect(shown).toContain('href="#since-last"');
  });
});

describe('print stylesheet', () => {
  const css = readFileSync(join(__dirname, 'features.css'), 'utf8');
  const printBlock = css.slice(css.indexOf('@media print'));
  it('hides navigation and buttons, forces light background and black text, expands details', () => {
    expect(css).toContain('@media print');
    for (const sel of ['.jr-topbar', '.jr-jump', '.jr-toolbar', 'button']) expect(printBlock).toContain(sel);
    expect(printBlock).toMatch(/display:\s*none\s*!important/);
    expect(printBlock).toMatch(/background:\s*#fff\s*!important/);
    expect(printBlock).toMatch(/color:\s*#000\s*!important/);
    expect(printBlock).toContain('details::details-content');
  });
});
