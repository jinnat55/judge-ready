/**
 * Presentational components. Props are FINAL; markup is functional (visual polish happens in the design pass).
 * TODO(opus-design): visual polish per docs/DESIGN.md.
 */
import { useEffect, useRef, useState } from 'react';
import type {
  AiSignal, DisclosureDraft, Evidence, Finding, FindingStatus, JudgeAnswer, JudgeViewItem, RepoFacts, RulePack, ScoreCard, Severity, Verdict,
} from '../../core/types';
import type { JudgeReadyError } from '../../core/errors';
import { ERROR_COPY } from '../errorCopy';
import { NO_AI_SIGNAL_DISCLAIMER, PRODUCT_LIMITATIONS } from '../../core/config';
import { isSafeHttpUrl } from '../links';

/* ----------------------------- helpers ----------------------------- */

/** Status is never conveyed by colour alone: icon + word. */
export const STATUS_META: Readonly<Record<FindingStatus, { icon: string; word: string }>> = {
  pass: { icon: '✓', word: 'Pass' },
  warn: { icon: '!', word: 'Warning' },
  fail: { icon: '✕', word: 'Fail' },
  unknown: { icon: '?', word: 'Unknown' },
};

const VERDICT_META: Readonly<Record<Verdict, { icon: string; word: string; status: FindingStatus }>> = {
  ready: { icon: '✓', word: 'Ready', status: 'pass' },
  almost: { icon: '!', word: 'Almost ready', status: 'warn' },
  'not-ready': { icon: '✕', word: 'Not ready', status: 'fail' },
};

const ANSWER_META: Readonly<Record<JudgeAnswer, { icon: string; word: string; status: FindingStatus }>> = {
  yes: { icon: '✓', word: 'Yes', status: 'pass' },
  partly: { icon: '◐', word: 'Partly', status: 'warn' },
  no: { icon: '✕', word: 'No', status: 'fail' },
};

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Counts a number up from 0 to `target` (instantly under prefers-reduced-motion). */
function useCountUp(target: number, durationMs = 900): number {
  const [value, setValue] = useState(() => (prefersReducedMotion() ? target : 0));
  useEffect(() => {
    if (prefersReducedMotion() || typeof requestAnimationFrame !== 'function') {
      setValue(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number): void => {
      const t = Math.min(1, (now - start) / durationMs);
      setValue(Math.round(target * (1 - Math.pow(1 - t, 3))));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, durationMs]);
  return value;
}

function EvidenceItem({ e }: { e: Evidence }) {
  return (
    <li className="jr-evidence">
      {isSafeHttpUrl(e.url) ? (
        <a href={e.url} target="_blank" rel="noopener noreferrer">
          {e.label}
          <span className="jr-sr-only"> (opens GitHub in a new tab)</span>
        </a>
      ) : (
        <span>{e.label}</span>
      )}
      {e.snippet ? <code className="jr-code jr-snippet"> {e.snippet}</code> : null}
    </li>
  );
}

/* ----------------------------- score card ----------------------------- */

export interface ScoreCardViewProps { scorecard: ScoreCard; pack: RulePack; repoLabel: string; scannedAt: string }
/** Big readiness dial (0-100) + verdict chip + counts + caveats. The dial counts up from 0 unless reduced motion is on. */
export function ScoreCardView({ scorecard, pack, repoLabel, scannedAt }: ScoreCardViewProps) {
  const shown = useCountUp(scorecard.readinessScore);
  const verdict = VERDICT_META[scorecard.verdict];
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const when = Number.isFinite(Date.parse(scannedAt)) ? new Date(scannedAt).toLocaleString() : scannedAt;
  return (
    <section className="jr-surface jr-scorecard" aria-labelledby="score-h" data-status={verdict.status}>
      <h2 id="score-h">{repoLabel} vs {pack.name}</h2>
      <div className="jr-dial">
        <svg viewBox="0 0 120 120" width="160" height="160" aria-hidden="true" focusable="false" className="jr-dial__svg">
          <circle className="jr-dial__track" cx="60" cy="60" r={radius} fill="none" strokeWidth="9" />
          <circle
            className="jr-dial__fill" cx="60" cy="60" r={radius} fill="none" strokeWidth="9" strokeLinecap="round"
            strokeDasharray={circumference} strokeDashoffset={circumference * (1 - shown / 100)} transform="rotate(-90 60 60)"
          />
        </svg>
        <p className="jr-score">
          <span aria-hidden="true">{shown}</span>
          <span className="jr-sr-only">Readiness score {scorecard.readinessScore} out of 100</span>
        </p>
      </div>
      <p className={`jr-verdict jr-verdict--${scorecard.verdict}`}>
        <span aria-hidden="true">{verdict.icon} </span>{verdict.word}
      </p>
      <ul className="jr-counts" aria-label="Findings by status">
        {(['pass', 'warn', 'fail', 'unknown'] as const).map((s) => (
          <li key={s} data-status={s}><span aria-hidden="true">{STATUS_META[s].icon} </span>{scorecard.counts[s]} {STATUS_META[s].word.toLowerCase()}</li>
        ))}
      </ul>
      <p className="jr-muted">Based on weighted rules: blockers count 3, warnings 1, info rules are not scored. Scanned {when}.</p>
      <ul className="jr-caveats">{scorecard.caveats.map((c) => <li key={c}>{c}</li>)}</ul>
    </section>
  );
}

/* ----------------------------- judge view ----------------------------- */

export interface JudgeViewProps { items: JudgeViewItem[] }
/** The 4 "first 2 minutes" questions as large yes/partly/no tiles. */
export function JudgeView({ items }: JudgeViewProps) {
  return (
    <section className="jr-surface" aria-labelledby="judge-h">
      <h2 id="judge-h">The judge's first 2 minutes</h2>
      <ul className="jr-judge-grid">
        {items.map((i) => {
          const a = ANSWER_META[i.answer];
          return (
            <li key={i.id} className="jr-judge-tile" data-answer={i.answer} data-status={a.status}>
              <p className="jr-judge-tile__answer"><span aria-hidden="true">{a.icon} </span>{a.word}</p>
              <p className="jr-judge-tile__question"><strong>{i.question}</strong></p>
              <p className="jr-judge-tile__detail">{i.detail}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ----------------------------- findings ----------------------------- */

export interface FindingsListProps { findings: Finding[] }
const GROUP_TITLES: Readonly<Record<Severity, string>> = { blocker: 'Blockers', warning: 'Warnings', info: 'Info' };
const STATUS_ORDER: readonly FindingStatus[] = ['fail', 'warn', 'unknown', 'pass'];

/** Grouped by severity (blocker, warning, info); within group: fail, warn, unknown, pass. Each row is a <details>
 *  widget (keyboard accessible); evidence links open github.com in a new tab with rel="noopener noreferrer". */
export function FindingsList({ findings }: FindingsListProps) {
  const groups: Severity[] = ['blocker', 'warning', 'info'];
  return (
    <section className="jr-surface" aria-labelledby="findings-h">
      <h2 id="findings-h">Rule compliance</h2>
      {groups.map((g) => {
        const rows = findings
          .map((f, i) => ({ f, i }))
          .filter((x) => x.f.severity === g)
          .sort((a, b) => STATUS_ORDER.indexOf(a.f.status) - STATUS_ORDER.indexOf(b.f.status) || a.i - b.i)
          .map((x) => x.f);
        if (rows.length === 0) return null;
        const attention = rows.filter((f) => f.status === 'fail' || f.status === 'warn').length;
        return (
          <div key={g} className="jr-finding-group">
            <h3>
              {GROUP_TITLES[g]} <span className="jr-muted">({attention === 0 ? 'all clear' : `${attention} need attention`})</span>
            </h3>
            <ul className="jr-finding-list">
              {rows.map((f) => {
                const s = STATUS_META[f.status];
                return (
                  <li key={f.ruleId} data-status={f.status} className="jr-finding">
                    <details open={f.status === 'fail'}>
                      <summary>
                        <span className="jr-status"><span aria-hidden="true">{s.icon} </span>{s.word}</span> {f.title}
                      </summary>
                      <p>{f.message}</p>
                      {(f.status === 'fail' || f.status === 'warn') && f.fixHint ? <p><strong>How to fix:</strong> {f.fixHint}</p> : null}
                      <p><strong>Why it matters:</strong> {f.whyItMatters}</p>
                      <p className="jr-muted"><strong>Source:</strong> {f.sourceNote}</p>
                      {f.evidence.length > 0 ? (
                        <>
                          <p className="jr-visually-label"><strong>Evidence</strong></p>
                          <ul>{f.evidence.map((e, i) => <EvidenceItem key={`${e.label}-${i}`} e={e} />)}</ul>
                        </>
                      ) : null}
                    </details>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </section>
  );
}

/* ----------------------------- AI signals ----------------------------- */

export interface AiSignalsPanelProps { facts: RepoFacts }
const KIND_LABEL: Readonly<Record<AiSignal['kind'], string>> = {
  'co-author-trailer': 'commit co-author',
  'bot-author': 'bot author',
  'generated-footer': 'generated-with footer',
  'config-file': 'config file',
  'readme-mention': 'README mention',
};

/** Lists AI signals with evidence. Always renders NO_AI_SIGNAL_DISCLAIMER visibly (not only for screen readers). */
export function AiSignalsPanel({ facts }: AiSignalsPanelProps) {
  const byTool = new Map<string, AiSignal[]>();
  for (const s of facts.aiSignals) byTool.set(s.tool, [...(byTool.get(s.tool) ?? []), s]);
  return (
    <section className="jr-surface" aria-labelledby="ai-h">
      <h2 id="ai-h">AI-use signals</h2>
      {byTool.size === 0 ? (
        <p>No AI-tool signals were found in the commits, config files or README that were read.</p>
      ) : (
        <ul className="jr-ai-list">
          {[...byTool.entries()].map(([tool, signals]) => (
            <li key={tool}>
              <strong>{tool === 'other' ? 'Other AI tool' : tool}</strong>
              <ul className="jr-chips">
                {signals.map((s) => (
                  <li key={`${s.kind}-${s.commitSha ?? s.path ?? ''}`} className="jr-chip">
                    <span>{KIND_LABEL[s.kind]}</span>: <code>{s.evidence}</code>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
      <p className="jr-disclaimer">{NO_AI_SIGNAL_DISCLAIMER}</p>
    </section>
  );
}

/* ----------------------------- copy + disclosure ----------------------------- */

export interface CopyButtonProps { text: string; label: string }

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the legacy path */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

/** Clipboard API with a textarea/execCommand fallback. Announces "Copied" (or a failure) via aria-live. */
export function CopyButton({ text, label }: CopyButtonProps) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const onClick = (): void => {
    void copyText(text).then((ok) => {
      setStatus(ok ? 'copied' : 'failed');
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setStatus('idle'), 2500);
    });
  };
  return (
    <span className="jr-copy">
      <button type="button" className="jr-btn" onClick={onClick}>{status === 'copied' ? 'Copied' : label}</button>
      <span aria-live="polite" className="jr-sr-only">
        {status === 'copied' ? 'Copied to clipboard' : status === 'failed' ? 'Copy failed. Select the text and copy it manually.' : ''}
      </span>
      {status === 'failed' ? <span className="jr-muted"> Copy failed. Select the text and copy it manually.</span> : null}
    </span>
  );
}

export interface DisclosurePanelProps { draft: DisclosureDraft }

/** Splits markdown on [[FILL IN: ...]] so placeholders can be highlighted. */
function highlightPlaceholders(markdown: string): Array<{ text: string; placeholder: boolean }> {
  const out: Array<{ text: string; placeholder: boolean }> = [];
  let last = 0;
  for (const m of markdown.matchAll(/\[\[FILL IN: [^\]]*\]\]/g)) {
    const at = m.index ?? 0;
    if (at > last) out.push({ text: markdown.slice(last, at), placeholder: false });
    out.push({ text: m[0], placeholder: true });
    last = at + m[0].length;
  }
  if (last < markdown.length) out.push({ text: markdown.slice(last), placeholder: false });
  return out;
}

/** Raw markdown with highlighted placeholders + CopyButton. */
export function DisclosurePanel({ draft }: DisclosurePanelProps) {
  const n = draft.placeholders.length;
  return (
    <section className="jr-surface" aria-labelledby="disc-h">
      <h2 id="disc-h">Disclosure draft</h2>
      <p>
        {n === 0 ? 'Every section was filled from detected facts. Read it before you paste it.' : `${n} item${n === 1 ? '' : 's'} need your input: replace each [[FILL IN: ...]] with a true statement.`}{' '}
        Nothing here is invented: unknown items are left as placeholders.
      </p>
      <pre className="jr-code" tabIndex={0} aria-label="Disclosure draft in markdown">
        {highlightPlaceholders(draft.markdown).map((part, i) =>
          part.placeholder ? <mark key={i} className="jr-placeholder">{part.text}</mark> : <span key={i}>{part.text}</span>,
        )}
      </pre>
      <CopyButton text={draft.markdown} label="Copy markdown" />
    </section>
  );
}

/* ----------------------------- errors + limitations ----------------------------- */

type ErrorAction = (typeof ERROR_COPY)[keyof typeof ERROR_COPY]['action'];
export interface ErrorBannerProps { error: JudgeReadyError; onAction: (action: ErrorAction) => void }

const ACTION_LABEL: Readonly<Record<ErrorAction, string>> = {
  retry: 'Try again',
  'use-sample': 'Use a sample instead',
  'edit-url': 'Edit the URL',
  'add-token': 'Add a token',
};

/** role="alert". Shows ERROR_COPY title/body; for rate-limited also shows local reset time from error.resetAt. */
export function ErrorBanner({ error, onAction }: ErrorBannerProps) {
  const copy = ERROR_COPY[error.code];
  const reset = error.code === 'rate-limited' && error.resetAt && Number.isFinite(Date.parse(error.resetAt)) ? new Date(error.resetAt) : null;
  const detail = (error.code === 'github-error' || error.code === 'network') && error.message ? error.message : null;
  return (
    <div role="alert" className="jr-surface jr-error" id="scan-error">
      <p><strong>{copy.title}</strong></p>
      <p>{copy.body}</p>
      {reset ? <p>The limit resets at {reset.toLocaleTimeString()} (your local time).</p> : null}
      {detail ? <p className="jr-muted">{detail}</p> : null}
      <button type="button" className="jr-btn" onClick={() => onAction(copy.action)}>{ACTION_LABEL[copy.action]}</button>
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
