import type { RunDiff } from '../../core/compare/diff';
import { formatDelta, isUnchanged } from '../../core/compare/diff';

/** "Since your last check": readiness change, rules that moved, drill change. Rendered only when a previous result exists. */
export function SincePanel({ diff }: { diff: RunDiff | null | undefined }) {
  if (!diff) return null;
  const when = Number.isFinite(Date.parse(diff.previousScannedAt)) ? new Date(diff.previousScannedAt).toLocaleString() : diff.previousScannedAt;
  return (
    <section className="jr-panel jr-since" id="since-last" aria-labelledby="since-h">
      <div className="jr-panel__head">
        <h2 id="since-h">Since your last check</h2>
        <p className="jr-panel__meta">
          Compared with the check at {when} ({diff.sameCommit ? 'same commit' : <>commit <code>{diff.previousSha.slice(0, 7)}</code></>}). Kept in this tab only.
        </p>
      </div>
      <p className="jr-since__readiness">
        <strong>Readiness snapshot:</strong> {diff.previousReadiness} to {diff.currentReadiness} ({formatDelta(diff.readinessDelta)}
        {diff.readinessDelta !== 0 ? ' points' : ''})
      </p>
      {isUnchanged(diff) ? <p className="jr-help">No rule changed status.</p> : null}
      {diff.newlyPassing.length > 0 ? (
        <div>
          <h3 className="jr-since__h">Newly passing ({diff.newlyPassing.length})</h3>
          <ul className="jr-since__list">
            {diff.newlyPassing.map((c) => <li key={c.ruleId} data-status="pass"><span aria-hidden="true">+ </span>{c.title} <code>{c.ruleId}</code></li>)}
          </ul>
        </div>
      ) : null}
      {diff.newlyFailing.length > 0 ? (
        <div>
          <h3 className="jr-since__h">Newly failing or unknown ({diff.newlyFailing.length})</h3>
          <ul className="jr-since__list">
            {diff.newlyFailing.map((c) => (
              <li key={c.ruleId} data-status={c.to}>
                <span aria-hidden="true">- </span>{c.title} <code>{c.ruleId}</code>: now {c.to === 'warn' ? 'warning' : c.to}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {diff.drillDelta !== null && diff.previousDrill !== null && diff.currentDrill !== null ? (
        <p className="jr-since__drill">
          <strong>Comprehension drill:</strong> {diff.previousDrill} to {diff.currentDrill} ({formatDelta(diff.drillDelta)}
          {diff.drillDelta !== 0 ? ' points' : ''}). Scored separately from readiness.
        </p>
      ) : null}
    </section>
  );
}
