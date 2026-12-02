import type { AnalyzerFn, Evidence, EventWindowFact, FileRef, ReadmeSection, RepoSnapshot, RulePack } from '../types';
import { docFiles, lineAt, outcome, snippet } from './util';
import { findReadmePath } from './readme';

/** Headings that state what was built during the event. */
export const EVENT_HEADING_RE = /\b(built during|during the (hackathon|event)|hackathon (work|scope|submission|period)|event[- ]window|what (we|i) built|timeline|pre-?existing|prior work|new (work|code) (in|during))\b/i;
/** Prose that counts as an event-window statement anywhere in README/docs. */
export const EVENT_STATEMENT_RE = /\b(during the (hackathon|event|submission period)|(built|created|developed|started) (entirely |from scratch )?(during|for|within) (the )?(hackathon|event|submission period|jam)|before the (hackathon|event)|pre-?existing (code|work|project))\b/i;

/**
 * Extract event-window facts. Statement found if a EVENT_HEADING section exists or EVENT_STATEMENT_RE matches allDocsText.
 * Commit stats: firstCommitAt/lastCommitAt from snapshot.commits (min/max authoredAt). If pack.event.startsAt/endsAt are
 * both set, count commits with authoredAt inside [start, end] and before start; else both null.
 * If truncated.commits, firstCommitAt is "oldest fetched", which the UI must label as such.
 */
export function extractEventWindow(snapshot: RepoSnapshot, readmeSections: readonly ReadmeSection[], pack: RulePack): EventWindowFact {
  const evidence: FileRef[] = [];
  const readmePath = findReadmePath(snapshot);
  const headingSection = readmeSections.find((s) => s.level > 0 && EVENT_HEADING_RE.test(s.heading));
  if (headingSection && readmePath) {
    evidence.push({ path: readmePath, line: headingSection.startLine, snippet: snippet(`${headingSection.heading}: ${headingSection.body}`, 160) });
  }
  if (evidence.length === 0) {
    for (const [path, text] of docFiles(snapshot)) {
      const m = EVENT_STATEMENT_RE.exec(text);
      if (m) {
        const line = lineAt(text, m.index);
        evidence.push({ path, line, snippet: snippet(text.split('\n')[line - 1] ?? m[0], 160) });
        break;
      }
    }
  }

  const times = snapshot.commits
    .map((c) => ({ iso: c.authoredAt, t: Date.parse(c.authoredAt) }))
    .filter((x) => Number.isFinite(x.t));
  let first: { iso: string; t: number } | null = null;
  let last: { iso: string; t: number } | null = null;
  for (const x of times) {
    if (!first || x.t < first.t) first = x;
    if (!last || x.t > last.t) last = x;
  }
  const start = pack.event.startsAt ? Date.parse(pack.event.startsAt) : NaN;
  const end = pack.event.endsAt ? Date.parse(pack.event.endsAt) : NaN;
  const hasWindow = Number.isFinite(start) && Number.isFinite(end);
  return {
    statementFound: evidence.length > 0,
    statementEvidence: evidence,
    firstCommitAt: first?.iso ?? null,
    lastCommitAt: last?.iso ?? null,
    commitsInWindow: hasWindow ? times.filter((x) => x.t >= start && x.t <= end).length : null,
    commitsBeforeWindow: hasWindow ? times.filter((x) => x.t < start).length : null,
  };
}

/**
 * Rule check ("event-window work is identified").
 * - pass: statementFound.
 * - fail: no statement and commitsBeforeWindow > 0 (pre-existing work not identified).
 * - warn: otherwise (add a statement anyway).
 */
export const checkEventWindow: AnalyzerFn = (ctx) => {
  const { facts, snapshot, pack } = ctx;
  const ew = facts.eventWindow;
  const eventName = pack.event.name;
  const cleanEvidence: Evidence[] = ew.statementEvidence.map((r) => ({
    label: r.line ? `${r.path} line ${r.line}` : r.path,
    path: r.path,
    line: r.line,
    snippet: r.snippet,
  }));
  if (ew.firstCommitAt && ew.lastCommitAt) {
    const n = snapshot.commits.length;
    const oldest = snapshot.truncated.commits ? 'oldest fetched commit' : 'first commit';
    cleanEvidence.push({
      label: `${oldest} ${ew.firstCommitAt.slice(0, 10)} to latest ${ew.lastCommitAt.slice(0, 10)} (${n}${snapshot.truncated.commits ? '+' : ''} commits)`,
    });
  }
  if (ew.statementFound) {
    return outcome.pass(`The README says what was built during ${eventName}.`, cleanEvidence);
  }
  if ((ew.commitsBeforeWindow ?? 0) > 0) {
    return outcome.fail(
      `${ew.commitsBeforeWindow} commit${ew.commitsBeforeWindow === 1 ? '' : 's'} predate the ${eventName} window and the README does not say which work is new. Add a 'Built during ${eventName}' section.`,
      cleanEvidence,
    );
  }
  if (ew.commitsInWindow !== null && ew.commitsInWindow > 0) {
    return outcome.warn(`All scanned commits fall inside the event window, which is good, but add a short 'Built during ${eventName}' statement anyway so judges do not have to infer it.`, cleanEvidence);
  }
  return outcome.warn(`Add a short 'Built during ${eventName}' section with dates.`, cleanEvidence);
};
