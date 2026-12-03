import type { CheckReport } from '../types';
import { diffRuns, summarizeReport, type RunDiff, type RunSummary } from './diff';

/**
 * Last-result memory for "Since your last check". Module memory only: lost on reload, never written to browser storage.
 * Keyed by repository + rule pack for this tab session. Keeps small summaries, not repository content.
 */
interface Entry {
  /** The check before the latest one, with its drill score finalised. */
  previous: RunSummary | null;
  latest: RunSummary;
  /** Latest comprehension score seen for this repository + pack in this session. */
  latestDrill: number | null;
}

const entries = new Map<string, Entry>();

export function compareKey(report: CheckReport): string {
  const r = report.snapshot.repo;
  return `${r.owner}/${r.repo}`.toLowerCase() + `|${report.input.packId}|${report.pack.id}`;
}

/** Call once per completed check (including "Check again"). */
export function recordCheck(report: CheckReport): void {
  const key = compareKey(report);
  const old = entries.get(key);
  const previous = old ? { ...old.latest, drillScore: old.latestDrill } : null;
  entries.set(key, { previous, latest: summarizeReport(report, null), latestDrill: old?.latestDrill ?? null });
}

/** Call when the drill is finished (also when it is retaken). */
export function recordDrill(report: CheckReport, score: number): void {
  const key = compareKey(report);
  const e = entries.get(key);
  if (!e) return;
  e.latestDrill = score;
  e.latest = { ...e.latest, drillScore: score };
}

/** The diff against the check before this one, or null when there was no earlier check. */
export function getComparison(report: CheckReport): RunDiff | null {
  const e = entries.get(compareKey(report));
  if (!e || !e.previous) return null;
  return diffRuns(e.previous, e.latest);
}

export function clearCompareStore(): void {
  entries.clear();
}
