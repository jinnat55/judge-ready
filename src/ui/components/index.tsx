/**
 * Presentational components. Props are FINAL; markup is placeholder.
 * TODO(opus-design): visual polish per docs/DESIGN.md. TODO(sonnet): behaviour noted per component.
 */
import { useState } from 'react';
import type {
  DisclosureDraft, Finding, JudgeViewItem, RepoFacts, RulePack, ScoreCard, Severity,
} from '../../core/types';
import type { JudgeReadyError } from '../../core/errors';
import { ERROR_COPY } from '../errorCopy';
import { NO_AI_SIGNAL_DISCLAIMER, PRODUCT_LIMITATIONS } from '../../core/config';

export interface ScoreCardViewProps { scorecard: ScoreCard; pack: RulePack; repoLabel: string; scannedAt: string }
/** Big readiness dial (0-100) + verdict chip + counts + caveats. TODO(sonnet): animate dial from 0 (respect reduced motion). */
export function ScoreCardView({ scorecard, pack, repoLabel }: ScoreCardViewProps) {
  return (
    <section className="jr-surface jr-scorecard" aria-labelledby="score-h">
      <h2 id="score-h">{repoLabel} vs {pack.name}</h2>
      <p className="jr-score" aria-label={`Readiness score ${scorecard.readinessScore} out of 100`}>{scorecard.readinessScore}</p>
      <p className={`jr-verdict jr-verdict--${scorecard.verdict}`}>{scorecard.verdict}</p>
      <ul className="jr-caveats">{scorecard.caveats.map((c) => <li key={c}>{c}</li>)}</ul>
    </section>
  );
}

export interface JudgeViewProps { items: JudgeViewItem[] }
/** The 4 "first 2 minutes" questions as large yes/partly/no tiles. */
export function JudgeView({ items }: JudgeViewProps) {
  return (
    <section className="jr-surface" aria-labelledby="judge-h">
      <h2 id="judge-h">The judge's first 2 minutes</h2>
      <ul>{items.map((i) => <li key={i.id} data-answer={i.answer}><strong>{i.question}</strong> {i.answer}: {i.detail}</li>)}</ul>
    </section>
  );
}

export interface FindingsListProps { findings: Finding[] }
/** Grouped by severity (blocker, warning, info); within group: fail, warn, unknown, pass. Each row expandable
 *  (evidence links open github.com in a new tab with rel="noopener noreferrer"). TODO(sonnet): grouping + disclosure widgets. */
export function FindingsList({ findings }: FindingsListProps) {
  const groups: Severity[] = ['blocker', 'warning', 'info'];
  return (
    <section className="jr-surface" aria-labelledby="findings-h">
      <h2 id="findings-h">Rule compliance</h2>
      {groups.map((g) => (
        <div key={g}>
          <h3>{g}</h3>
          <ul>{findings.filter((f) => f.severity === g).map((f) => <li key={f.ruleId} data-status={f.status}>{f.title}: {f.message}</li>)}</ul>
        </div>
      ))}
    </section>
  );
}

export interface AiSignalsPanelProps { facts: RepoFacts }
/** Lists AI signals with evidence. MUST always render NO_AI_SIGNAL_DISCLAIMER visibly (not only for screen readers). */
export function AiSignalsPanel({ facts }: AiSignalsPanelProps) {
  return (
    <section className="jr-surface" aria-labelledby="ai-h">
      <h2 id="ai-h">AI-use signals</h2>
      <ul>{facts.aiSignals.map((s) => <li key={`${s.tool}-${s.kind}`}>{s.tool} ({s.kind}): {s.evidence}</li>)}</ul>
      <p className="jr-disclaimer">{NO_AI_SIGNAL_DISCLAIMER}</p>
    </section>
  );
}

export interface CopyButtonProps { text: string; label: string }
/** navigator.clipboard.writeText with fallback (select a hidden textarea + execCommand). Announces "Copied" via aria-live. */
export function CopyButton({ text, label }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  return (
    <button type="button" className="jr-btn" onClick={() => { void navigator.clipboard?.writeText(text).then(() => setCopied(true)); }}>
      {label}<span aria-live="polite" className="jr-sr-only">{copied ? 'Copied' : ''}</span>
    </button>
  );
}

export interface DisclosurePanelProps { draft: DisclosureDraft }
/** Rendered markdown preview + raw markdown + CopyButton. Placeholders highlighted ([[FILL IN: ...]]). */
export function DisclosurePanel({ draft }: DisclosurePanelProps) {
  return (
    <section className="jr-surface" aria-labelledby="disc-h">
      <h2 id="disc-h">Disclosure draft</h2>
      <p>{draft.placeholders.length} item(s) need your input.</p>
      <pre className="jr-code">{draft.markdown}</pre>
      <CopyButton text={draft.markdown} label="Copy markdown" />
    </section>
  );
}

export interface ErrorBannerProps { error: JudgeReadyError; onAction: (action: (typeof ERROR_COPY)[keyof typeof ERROR_COPY]['action']) => void }
/** role="alert". Shows ERROR_COPY title/body; for rate-limited also shows local reset time from error.resetAt. */
export function ErrorBanner({ error, onAction }: ErrorBannerProps) {
  const copy = ERROR_COPY[error.code];
  return (
    <div role="alert" className="jr-surface jr-error">
      <strong>{copy.title}</strong> <span>{copy.body}</span>
      <button type="button" className="jr-btn" onClick={() => onAction(copy.action)}>{copy.action}</button>
    </div>
  );
}

/** Honest product limitations (footer of Results, and About on Landing). */
export function LimitationsNote() {
  return (
    <aside className="jr-limitations" aria-label="Limitations of Judge-Ready">
      <h2>What Judge-Ready cannot tell you</h2>
      <ul>{PRODUCT_LIMITATIONS.map((l) => <li key={l}>{l}</li>)}</ul>
    </aside>
  );
}
