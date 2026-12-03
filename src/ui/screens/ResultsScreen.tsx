import type { CheckReport } from '../../core/types';
import { isSafeHttpUrl } from '../links';
import { SincePanel } from '../components/SincePanel';
import type { RunDiff } from '../../core/compare/diff';
import { ReportToolbar } from '../components/ReportToolbar';
import { QaPrepPanel } from '../components/QaPrep';
import { generateQa } from '../../core/qa/generateQa';
import { CUSTOM_PACK_ID, CUSTOM_PACK_LABEL } from '../../rules/customPack';
import {
  AiSignalsPanel, BrandMark, DemoDataBanner, DisclosureCallout, DisclosurePanel, FindingsList, Icon, JudgeView, ScoreCardView, StatusBadge, ThemeToggle,
} from '../components';
import { LaunchScene, type SceneLamp, type SceneState } from '../components/LaunchScene';
import type { JudgeAnswer, Verdict } from '../../core/types';

const LAMP_FOR: Readonly<Record<JudgeAnswer, SceneLamp>> = { yes: 'pass', partly: 'warn', no: 'fail' };
const SCENE_FOR: Readonly<Record<Verdict, SceneState>> = { ready: 'ready', almost: 'hold-warn', 'not-ready': 'hold-fail' };

export interface ResultsScreenProps {
  report: CheckReport;
  onStartDrill: () => void;
  /** Re-run the same input (bypasses nothing; cache makes it cheap). */
  onRescan: () => void;
  onReset: () => void;
  /** Comparison with the previous check of the same repo and pack in this tab (memory only); hidden when absent. */
  since?: RunDiff | null;
}

/**
 * Screen 3, top to bottom: header (repo, sha, pack, API use, pack notes) -> [readiness snapshot | judge's first 2 minutes]
 * -> disclosure callout (copy) -> Top 3 fixes -> Rule compliance -> [AI signals | Disclosure draft] -> drill CTA.
 * Readiness (this screen) and comprehension (drill) are separate metrics and are never combined.
 */
export function ResultsScreen({ report, onStartDrill, onRescan, onReset, since }: ResultsScreenProps) {
  const { snapshot, pack, scorecard, rateLimit } = report;
  const repoLabel = `${snapshot.repo.owner}/${snapshot.repo.repo}`;
  const isSample = snapshot.source === 'fixture';
  return (
    <main className="jr-results-page">
      <div className="jr-masthead">
        <LaunchScene variant="compact" lamps={scorecard.judgeView.map((j) => LAMP_FOR[j.answer])} state={SCENE_FOR[scorecard.verdict]} />
        <header className="jr-topbar">
          <BrandMark compact />
          <div className="jr-topbar__actions">
            <button type="button" className="jr-btn jr-btn--quiet" onClick={onRescan}><Icon name="refresh" />Check again</button>
            <button type="button" className="jr-btn jr-btn--quiet" onClick={onReset}><Icon name="arrow-left" />Check another repo</button>
          </div>
          <ThemeToggle />
        </header>
        <div className="jr-masthead__title">
          <h1>Results for {repoLabel}</h1>
          <ul className="jr-meta" aria-label="Scan details">
            <li className="jr-meta__item">Commit <code>{snapshot.sha.slice(0, 7)}</code>{snapshot.source === 'cache' ? ' (served from cache)' : ''}</li>
            {report.input.packId === CUSTOM_PACK_ID ? (
              <li className="jr-meta__item" data-custom-pack="true">{CUSTOM_PACK_LABEL}: {pack.name}{pack.verifiedAt ? `, rules checked ${pack.verifiedAt}` : ''}</li>
            ) : (
              <li className="jr-meta__item">{pack.name}{pack.verifiedAt ? `, rules checked ${pack.verifiedAt}` : ''}</li>
            )}
            {!isSample ? (
              <li className="jr-meta__item">
                {snapshot.apiRequestsUsed} GitHub API request{snapshot.apiRequestsUsed === 1 ? '' : 's'}{rateLimit ? `, ${rateLimit.remaining} of ${rateLimit.limit} left this hour` : ''}
              </li>
            ) : null}
          </ul>
        </div>
      </div>

      <div className="jr-screen jr-results">
      {isSample ? <DemoDataBanner /> : null}

      <div className="jr-results-header">
        {pack.notes && pack.notes.length > 0 ? (
          <ul className="jr-pack-notes" aria-label="Notes about this rule pack">
            {pack.notes.map((n) => <li key={n}>{linkify(n)}</li>)}
          </ul>
        ) : null}
        <nav className="jr-jump" aria-label="Sections of this report">
          {since ? <a href="#since-last">Since last check</a> : null}
          <a href="#judge-view">Judge view</a>
          <a href="#fixes">Top fixes</a>
          <a href="#rules">Rules</a>
          <a href="#ai-signals">AI signals</a>
          <a href="#disclosure">Disclosure draft</a>
          <a href="#qa-prep">Q&amp;A prep</a>
          <a href="#drill-cta">Drill</a>
        </nav>
      </div>

      <ReportToolbar report={report} />

      <SincePanel diff={since} />

      <div className="jr-hero-grid">
        <ScoreCardView scorecard={scorecard} pack={pack} repoLabel={repoLabel} scannedAt={snapshot.fetchedAt} />
        <JudgeView items={scorecard.judgeView} />
      </div>

      <DisclosureCallout draft={report.disclosure} />

      <section className="jr-panel" aria-labelledby="fixes-h" id="fixes">
        <div className="jr-panel__head">
          <h2 id="fixes-h">Top 3 fixes</h2>
          <p className="jr-panel__meta">Most important first</p>
        </div>
        {scorecard.topFixes.length === 0 ? (
          <p className="jr-empty">Nothing to fix from the automated checks. Still read the official rules once more before you submit.</p>
        ) : (
          <ol className="jr-fixes">
            {scorecard.topFixes.map((f, i) => {
              const link = f.evidence.find((e) => isSafeHttpUrl(e.url));
              return (
                <li key={f.ruleId} data-status={f.status} className="jr-fix">
                  <span className="jr-fix__num" aria-hidden="true">{i + 1}</span>
                  <div className="jr-fix__body">
                    <p className="jr-fix__title">{f.title}</p>
                    <p className="jr-fix__meta"><StatusBadge status={f.status} size="sm" /> <span>{f.severity}</span></p>
                    <p className="jr-fix__hint">{f.fixHint}</p>
                    {link?.url ? (
                      <p>
                        <a href={link.url} target="_blank" rel="noopener noreferrer">
                          {link.label}<span className="jr-sr-only"> (opens GitHub in a new tab)</span>
                        </a>
                      </p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <FindingsList findings={report.findings} />

      <div className="jr-split">
        <AiSignalsPanel facts={report.facts} />
        <DisclosurePanel draft={report.disclosure} />
      </div>

      <QaPrepPanel items={generateQa(report.facts, snapshot, pack)} />

      <section className="jr-plate jr-cta" id="drill-cta" aria-labelledby="cta-h">
        <div className="jr-plate__inner jr-cta__inner">
          <div>
            <h2 id="cta-h" className="jr-cta__title">Can you defend your project?</h2>
            <p className="jr-cta__body">
              Judges ask about your own code. Answer up to 10 multiple-choice questions written from this repository's facts: entry point,
              framework, settings, services. This comprehension check is scored separately from the readiness snapshot above.
            </p>
          </div>
          <button type="button" className="jr-btn jr-btn--primary jr-btn--lg" onClick={onStartDrill}>Start the drill</button>
        </div>
      </section>
      </div>
    </main>
  );
}

/** Turns bare https URLs in a pack note into safe links. */
function linkify(text: string) {
  const parts = text.split(/(https?:\/\/[^\s)]+)/g);
  return parts.map((part, i) =>
    /^https?:\/\//.test(part) ? (
      <a key={i} href={part} target="_blank" rel="noopener noreferrer">{part}</a>
    ) : (
      part
    ),
  );
}
