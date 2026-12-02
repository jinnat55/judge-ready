import type { Finding, JudgeViewItem, RepoFacts, RepoSnapshot, RulePack, ScoreCard } from '../types';
import { notImplemented } from '../errors';

/** Severity weights for readinessScore. info is never scored. FINAL. */
export const SEVERITY_WEIGHT = { blocker: 3, warning: 1, info: 0 } as const;
/** Status credit. unknown is excluded from numerator AND denominator. FINAL. */
export const STATUS_CREDIT = { pass: 1, warn: 0.5, fail: 0 } as const;

/**
 * readinessScore = round(100 * Σ(weight*credit) / Σ(weight)) over findings with severity != info and status != unknown;
 *   100 if the denominator is 0.
 * verdict: 'not-ready' if any blocker has status 'fail'; else 'ready' if readinessScore >= 85 and no blocker 'warn';
 *   else 'almost'.
 * topFixes: see ScoreCard.topFixes docs.
 * caveats (append in this order when applicable):
 *   snapshot.source==='fixture' -> 'This is bundled sample data, not a live repository.'
 *   truncated.tree -> 'The repository tree was truncated by GitHub; some files were not seen.'
 *   truncated.files -> `Only ${coverage.filesScanned} of ${coverage.textFilesInTree} text files were read.`
 *   truncated.commits -> 'Only the latest 100 commits were checked.'
 *   always -> 'Automated checks can be wrong. Always read the official rules.'
 * TODO(sonnet): implement.
 */
export function buildScoreCard(findings: readonly Finding[], facts: RepoFacts, snapshot: RepoSnapshot, pack: RulePack): ScoreCard {
  return notImplemented(`buildScoreCard(${findings.length}, ${facts.readmePath}, ${snapshot.sha}, ${pack.id})`);
}

/**
 * The 4 "first 2 minutes" questions, ALWAYS in this order with these exact question strings:
 *  find-demo:          'Can a judge find a demo in under 2 minutes?'
 *      yes: README has a video or live-demo link in the first 40 lines or in a section whose heading matches /demo/i;
 *      partly: a demo link exists elsewhere (incl. repo homepage); no: none.
 *  run-it:             'Can a judge run it from the README?'
 *      yes: setup-type finding pass AND >= 1 entry point; partly: run commands exist but not in README, or setup warn; no: otherwise.
 *  understand-problem: 'Can a judge understand the problem it solves?'
 *      yes: description non-empty OR README preamble >= 30 words OR a PROBLEM_HEADING section with >= 30 words;
 *      partly: README exists but only shorter text; no: no README and no description.
 *  see-disclosures:    'Can a judge see the required disclosures?'
 *      yes: all findings whose rule.judgeView === 'see-disclosures' pass; partly: none fail; no: any fail.
 * relatedRuleIds: ids of pack rules with matching judgeView.
 * TODO(sonnet): implement.
 */
export function buildJudgeView(findings: readonly Finding[], facts: RepoFacts, snapshot: RepoSnapshot, pack: RulePack): JudgeViewItem[] {
  return notImplemented(`buildJudgeView(${findings.length}, ${facts.readmePath}, ${snapshot.sha}, ${pack.id})`);
}
