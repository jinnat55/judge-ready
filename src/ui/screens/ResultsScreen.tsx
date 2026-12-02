import type { CheckReport } from '../../core/types';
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
 * TODO(sonnet): Top 3 fixes block, header metadata, fixture badge ("Sample data").
 */
export function ResultsScreen({ report, onStartDrill, onRescan, onReset }: ResultsScreenProps) {
  const repoLabel = `${report.snapshot.repo.owner}/${report.snapshot.repo.repo}`;
  return (
    <main className="jr-screen jr-results">
      <ScoreCardView scorecard={report.scorecard} pack={report.pack} repoLabel={repoLabel} scannedAt={report.snapshot.fetchedAt} />
      <JudgeView items={report.scorecard.judgeView} />
      <FindingsList findings={report.findings} />
      <AiSignalsPanel facts={report.facts} />
      <DisclosurePanel draft={report.disclosure} />
      <button type="button" className="jr-btn jr-btn--primary" onClick={onStartDrill}>Can you defend your project?</button>
      <button type="button" className="jr-btn" onClick={onRescan}>Check again</button>
      <button type="button" className="jr-btn" onClick={onReset}>Check another repo</button>
      <LimitationsNote />
    </main>
  );
}
