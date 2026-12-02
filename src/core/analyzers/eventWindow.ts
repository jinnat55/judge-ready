import type { AnalyzerFn, EventWindowFact, ReadmeSection, RepoSnapshot, RulePack } from '../types';
import { notImplemented } from '../errors';

/** Headings that state what was built during the event. */
export const EVENT_HEADING_RE = /\b(built during|during the (hackathon|event)|hackathon (work|scope|submission|period)|event[- ]window|what (we|i) built|timeline|pre-?existing|prior work|new (work|code) (in|during))\b/i;
/** Prose that counts as an event-window statement anywhere in README/docs. */
export const EVENT_STATEMENT_RE = /\b(during the (hackathon|event|submission period)|(built|created|developed|started) (entirely |from scratch )?(during|for|within) (the )?(hackathon|event|submission period|jam)|before the (hackathon|event)|pre-?existing (code|work|project))\b/i;

/**
 * Extract event-window facts. Statement found if a EVENT_HEADING section exists or EVENT_STATEMENT_RE matches allDocsText.
 * Commit stats: firstCommitAt/lastCommitAt from snapshot.commits (min/max authoredAt). If pack.event.startsAt/endsAt are
 * both set, count commits with authoredAt inside [start, end] and before start; else both null.
 * If truncated.commits, firstCommitAt is "oldest fetched", which the UI must label as such.
 * TODO(sonnet): implement.
 */
export function extractEventWindow(snapshot: RepoSnapshot, readmeSections: readonly ReadmeSection[], pack: RulePack): EventWindowFact {
  return notImplemented(`extractEventWindow(${snapshot.repo.repo}, ${readmeSections.length}, ${pack.id})`);
}

/**
 * Rule check ("event-window work is identified").
 * - pass: statementFound.
 * - warn: no statement, but pack has event dates and ALL commits fall inside the window (message suggests adding a statement anyway),
 *         OR no statement and pack has no dates (message: "Add a short 'Built during <event>' section with dates.").
 *   Exception -> fail: no statement and commitsBeforeWindow > 0 (pre-existing work not identified).
 * Evidence: statement section; commit date range "first ... last (N commits)".
 * TODO(sonnet): implement.
 */
export const checkEventWindow: AnalyzerFn = (ctx) => notImplemented(`checkEventWindow(${ctx.rule.id})`);
