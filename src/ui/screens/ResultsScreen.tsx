import type { CheckReport } from '../../core/types';
import { isSafeHttpUrl } from '../links';
import { AiSignalsPanel, DisclosurePanel, FindingsList, JudgeView, LimitationsNote, ScoreCardView } from '../components';

export interface ResultsScreenProps {
  report: CheckReport;
  onStartDrill: () => void;
  /** Re-run the same input (bypasses nothing; cache makes it cheap). */
  onRescan: () => void;
  onReset: () => void;
}

/**
 * Screen 3, top to bottom: ScoreCardView (hero) -> JudgeView -> "Top 3 fixes" -> FindingsList -> AiSignalsPanel ->
 * DisclosurePanel -> CTA "Can you defend your project?" (starts drill) -> LimitationsNote.
 * Header shows repo, sha (7 chars), pack, scannedAt, API requests used and remaining rate limit when known.
 */
export function ResultsScreen({ report, onStartDrill, onRescan, onReset }: ResultsScreenProps) {
  const { snapshot, pack, scorecard, rateLimit } = report;
  const repoLabel = `${snapshot.repo.owner}/${snapshot.repo.repo}`;
  const isSample = snapshot.source === 'fixture';
  return (
    <main className="jr-screen jr-results">
      <header className="jr-results-header">
        <h1>Results for {repoLabel}</h1>
        {isSample ? <p className="jr-badge" role="note">Sample data</p> : null}
        <ul className="jr-meta">
          <li>Commit <code>{snapshot.sha.slice(0, 7)}</code>{snapshot.source === 'cache' ? ' (served from cache)' : ''}</li>
          <li>Rule pack: {pack.name}{pack.verifiedAt ? ` (rules checked ${pack.verifiedAt})` : ''}</li>
          {!isSample ? <li>{snapshot.apiRequestsUsed} GitHub API request{snapshot.apiRequestsUsed === 1 ? '' : 's'} used{rateLimit ? `, ${rateLimit.remaining} of ${rateLimit.limit} left this hour` : ''}</li> : null}
        </ul>
        {pack.notes && pack.notes.length > 0 ? (
          <ul className="jr-pack-notes" aria-label="Notes about this rule pack">
            {pack.notes.map((n) => <li key={n}>{linkify(n)}</li>)}
          </ul>
        ) : null}
      </header>
      <ScoreCardView scorecard={scorecard} pack={pack} repoLabel={repoLabel} scannedAt={snapshot.fetchedAt} />
      <JudgeView items={scorecard.judgeView} />
      <section className="jr-surface" aria-labelledby="fixes-h">
        <h2 id="fixes-h">Top 3 fixes</h2>
        {scorecard.topFixes.length === 0 ? (
          <p>Nothing to fix from the automated checks. Still read the official rules once more.</p>
        ) : (
          <ol className="jr-fixes">
            {scorecard.topFixes.map((f) => {
              const link = f.evidence.find((e) => isSafeHttpUrl(e.url));
              return (
                <li key={f.ruleId} data-status={f.status}>
                  <p><strong>{f.title}</strong> <span className="jr-muted">({f.severity}, {f.status})</span></p>
                  <p>{f.fixHint}</p>
                  {link?.url ? (
                    <p>
                      <a href={link.url} target="_blank" rel="noopener noreferrer">
                        {link.label}<span className="jr-sr-only"> (opens GitHub in a new tab)</span>
                      </a>
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ol>
        )}
      </section>
      <FindingsList findings={report.findings} />
      <AiSignalsPanel facts={report.facts} />
      <DisclosurePanel draft={report.disclosure} />
      <div className="jr-actions">
        <button type="button" className="jr-btn jr-btn--primary" onClick={onStartDrill}>Can you defend your project?</button>
        <button type="button" className="jr-btn" onClick={onRescan}>Check again</button>
        <button type="button" className="jr-btn" onClick={onReset}>Check another repo</button>
      </div>
      <LimitationsNote />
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
