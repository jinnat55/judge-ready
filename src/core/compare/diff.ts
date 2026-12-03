import type { CheckReport, FindingStatus, Verdict } from '../types';

/** What we remember about one completed check (small, no repository content). */
export interface RunSummary {
  sha: string;
  scannedAt: string;
  readiness: number;
  verdict: Verdict;
  /** ruleId -> status */
  rules: Record<string, FindingStatus>;
  /** ruleId -> title (for display) */
  titles: Record<string, string>;
  /** Comprehension drill score (0-100) known for this run, or null when the drill was not taken. */
  drillScore: number | null;
}

export interface RuleChange {
  ruleId: string;
  title: string;
  from: FindingStatus;
  to: FindingStatus;
}

export interface RunDiff {
  /** Current minus previous readiness points. */
  readinessDelta: number;
  previousReadiness: number;
  currentReadiness: number;
  /** Rules that were not passing and now pass. */
  newlyPassing: RuleChange[];
  /** Rules that passed and now fail, warn or are unknown (an unknown is never a pass). */
  newlyFailing: RuleChange[];
  /** Current minus previous drill score; null unless both runs have a drill score. */
  drillDelta: number | null;
  previousDrill: number | null;
  currentDrill: number | null;
  sameCommit: boolean;
  previousScannedAt: string;
  previousSha: string;
}

export function summarizeReport(report: CheckReport, drillScore: number | null = null): RunSummary {
  const rules: Record<string, FindingStatus> = {};
  const titles: Record<string, string> = {};
  for (const f of report.findings) {
    rules[f.ruleId] = f.status;
    titles[f.ruleId] = f.title;
  }
  return {
    sha: report.snapshot.sha,
    scannedAt: report.snapshot.fetchedAt,
    readiness: report.scorecard.readinessScore,
    verdict: report.scorecard.verdict,
    rules,
    titles,
    drillScore,
  };
}

/** Pure comparison of two runs of the same repository and rule pack. Rules present in only one run are ignored. */
export function diffRuns(previous: RunSummary, current: RunSummary): RunDiff {
  const newlyPassing: RuleChange[] = [];
  const newlyFailing: RuleChange[] = [];
  for (const ruleId of Object.keys(current.rules).sort()) {
    if (!Object.prototype.hasOwnProperty.call(previous.rules, ruleId)) continue;
    const from = previous.rules[ruleId] as FindingStatus;
    const to = current.rules[ruleId] as FindingStatus;
    const change: RuleChange = { ruleId, title: current.titles[ruleId] ?? ruleId, from, to };
    if (from !== 'pass' && to === 'pass') newlyPassing.push(change);
    else if (from === 'pass' && to !== 'pass') newlyFailing.push(change);
  }
  const both = previous.drillScore !== null && current.drillScore !== null;
  return {
    readinessDelta: current.readiness - previous.readiness,
    previousReadiness: previous.readiness,
    currentReadiness: current.readiness,
    newlyPassing,
    newlyFailing,
    drillDelta: both ? (current.drillScore as number) - (previous.drillScore as number) : null,
    previousDrill: previous.drillScore,
    currentDrill: current.drillScore,
    sameCommit: previous.sha === current.sha,
    previousScannedAt: previous.scannedAt,
    previousSha: previous.sha,
  };
}

export function formatDelta(n: number): string {
  return n > 0 ? `+${n}` : n < 0 ? `-${Math.abs(n)}` : 'no change';
}

/** True when nothing changed (same readiness, no rule moved, drill unchanged or not retaken). */
export function isUnchanged(d: RunDiff): boolean {
  return d.readinessDelta === 0 && d.newlyPassing.length === 0 && d.newlyFailing.length === 0 && (d.drillDelta ?? 0) === 0;
}
