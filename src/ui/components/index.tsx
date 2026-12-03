/**
 * Presentational components. Props of the original components are unchanged (optional props were added only).
 * Visual system: docs/DESIGN.md ("Launch morning" light theme, "Night chambers" dark theme). Tokens only; no raw colours here.
 */
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import type {
  AiSignal, DisclosureDraft, Evidence, Finding, FindingStatus, JudgeAnswer, JudgeViewItem, RepoFacts, RulePack, ScoreCard, Severity, Verdict,
} from '../../core/types';
import type { JudgeReadyError } from '../../core/errors';
import { ERROR_COPY } from '../errorCopy';
import { NO_AI_SIGNAL_DISCLAIMER, PRODUCT_LIMITATIONS } from '../../core/config';
import { cachedSnapshotCount, clearSnapshotCache } from '../../core/github/cache';
import { isSafeHttpUrl } from '../links';
import { AI_TOOLS } from '../../core/data/aiTools';
import { setTheme, useTheme } from '../theme';

/* ----------------------------- helpers ----------------------------- */

/** Status is never conveyed by colour alone: icon + word. Badges render the word in capitals (PASS / FAIL ...). */
export const STATUS_META: Readonly<Record<FindingStatus, { icon: string; word: string }>> = {
  pass: { icon: '✓', word: 'Pass' },
  warn: { icon: '!', word: 'Warning' },
  fail: { icon: '✕', word: 'Fail' },
  unknown: { icon: '?', word: 'Unknown' },
};

const VERDICT_META: Readonly<Record<Verdict, { word: string; status: FindingStatus }>> = {
  ready: { word: 'Ready', status: 'pass' },
  almost: { word: 'Almost ready', status: 'warn' },
  'not-ready': { word: 'Not ready', status: 'fail' },
};

const ANSWER_META: Readonly<Record<JudgeAnswer, { word: string; status: FindingStatus; icon: IconName }>> = {
  yes: { word: 'Yes', status: 'pass', icon: 'check' },
  partly: { word: 'Partly', status: 'warn', icon: 'half' },
  no: { word: 'No', status: 'fail', icon: 'cross' },
};

const STATUS_ICON: Readonly<Record<FindingStatus, IconName>> = { pass: 'check', warn: 'bang', fail: 'cross', unknown: 'question' };

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Counts a number up from 0 to `target` (instantly under prefers-reduced-motion). */
function useCountUp(target: number, durationMs = 1100): number {
  const [value, setValue] = useState(() => (prefersReducedMotion() || typeof window === 'undefined' ? target : 0));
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

/**
 * Gentle pointer tilt for hero plates (fine pointers only; off under reduced motion). Writes --jr-rx / --jr-ry on
 * the element; CSS composes them with a resting tilt.
 */
export function useTilt<T extends HTMLElement>(ref: RefObject<T | null>, maxDeg = 4): void {
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof window.matchMedia !== 'function') return;
    if (prefersReducedMotion() || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    let raf = 0;
    const onMove = (e: PointerEvent): void => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        el.style.setProperty('--jr-ry', `${(x * maxDeg * 2).toFixed(2)}deg`);
        el.style.setProperty('--jr-rx', `${(-y * maxDeg * 2).toFixed(2)}deg`);
      });
    };
    const onLeave = (): void => {
      cancelAnimationFrame(raf);
      el.style.removeProperty('--jr-rx');
      el.style.removeProperty('--jr-ry');
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
    };
  }, [ref, maxDeg]);
}

/* ----------------------------- icons ----------------------------- */

export type IconName = 'check' | 'cross' | 'bang' | 'question' | 'half' | 'copy' | 'file' | 'external' | 'arrow-left' | 'refresh' | 'search' | 'play' | 'lock' | 'spark' | 'sun' | 'moon';

const ICON_PATHS: Readonly<Record<IconName, ReactNode>> = {
  check: <path d="M5 12.5l4.2 4.2L19 7" />,
  cross: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  bang: <><path d="M12 5v9" /><path d="M12 18.6v.4" /></>,
  question: <><path d="M9.2 9.2a2.9 2.9 0 115.1 1.9c-.9.9-2.3 1.5-2.3 3.1" /><path d="M12 18.6v.4" /></>,
  half: <><circle cx="12" cy="12" r="7" /><path d="M12 5a7 7 0 010 14z" fill="currentColor" /></>,
  copy: <><rect x="8.5" y="8.5" width="11" height="11" rx="2" /><path d="M15.5 8.5V6.5a2 2 0 00-2-2h-7a2 2 0 00-2 2v7a2 2 0 002 2h2" /></>,
  file: <><path d="M7 3.5h7l4 4v13H7z" /><path d="M14 3.5v4h4" /></>,
  external: <><path d="M14 4.5h5.5V10" /><path d="M19.5 4.5L11 13" /><path d="M18 14v5.5H4.5V6H10" /></>,
  'arrow-left': <path d="M19 12H5.5M11 6l-6 6 6 6" />,
  refresh: <><path d="M19 12a7 7 0 11-2.05-4.95" /><path d="M19 4.5V8h-3.5" /></>,
  search: <><circle cx="11" cy="11" r="6" /><path d="M15.5 15.5L20 20" /></>,
  play: <path d="M8 5.5v13l10.5-6.5z" />,
  lock: <><rect x="5.5" y="10.5" width="13" height="9" rx="2" /><path d="M8.5 10.5V8a3.5 3.5 0 017 0v2.5" /></>,
  spark: <path d="M12 3.5l1.9 5.6 5.6 1.9-5.6 1.9L12 18.5l-1.9-5.6L4.5 11l5.6-1.9z" />,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" /></>,
  moon: <path d="M19.5 14.5A7.5 7.5 0 019.5 4.5a7.5 7.5 0 1010 10z" />,
};

/** Decorative stroke icon (aria-hidden). Meaning is always carried by adjacent text. */
export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg className={`jr-icon${className ? ` ${className}` : ''}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false"
      fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      {ICON_PATHS[name]}
    </svg>
  );
}

/** Physical status badge: a lit LED with an icon, and the status word (shown in capitals). */
export function StatusBadge({ status, word, icon, size = 'md', caps = true }: { status: FindingStatus; word?: string; icon?: IconName; size?: 'sm' | 'md' | 'lg'; caps?: boolean }) {
  return (
    <span className={`jr-sbadge jr-sbadge--${size}${caps ? ' jr-sbadge--caps' : ''}`} data-status={status}>
      <span className="jr-sbadge__led"><Icon name={icon ?? STATUS_ICON[status]} /></span>
      <span className="jr-sbadge__word">{word ?? STATUS_META[status].word}</span>
    </span>
  );
}

/** Brass seal + wordmark. */
export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <span className={`jr-brand${compact ? ' jr-brand--compact' : ''}`}>
      <svg className="jr-brand__seal" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
        <circle cx="20" cy="20" r="18.5" className="jr-brand__rim" />
        <circle cx="20" cy="20" r="14" className="jr-brand__face" />
        <path d="M13.5 20.5l4.2 4.2 8.8-9.4" className="jr-brand__tick" />
      </svg>
      <span className="jr-brand__name">Judge-Ready</span>
    </span>
  );
}

/**
 * Light / dark switch for the header. aria-pressed reports the dark theme; the choice is kept in memory only
 * (src/ui/theme.ts), and until it is used the theme follows the system setting.
 */
export function ThemeToggle() {
  const dark = useTheme() === 'dark';
  return (
    <button type="button" className="jr-btn jr-btn--quiet jr-theme-toggle" aria-pressed={dark} onClick={() => setTheme(dark ? 'light' : 'dark')}>
      <span className="jr-theme-toggle__track" aria-hidden="true">
        <span className="jr-theme-toggle__knob"><Icon name={dark ? 'moon' : 'sun'} /></span>
      </span>
      <span className="jr-theme-toggle__label">Dark theme</span>
    </button>
  );
}

/** Persistent banner for bundled sample results. */
export function DemoDataBanner() {
  return (
    <div className="jr-demo-banner" role="note">
      <strong className="jr-demo-banner__title">DEMO DATA - NOT A LIVE REPOSITORY SCAN</strong>
      <span className="jr-demo-banner__body">This report uses a bundled, fictional repository so you can try Judge-Ready offline. Paste your own repository URL for a real check.</span>
    </div>
  );
}

function EvidenceItem({ e }: { e: Evidence }) {
  return (
    <li className="jr-evidence">
      <Icon name={e.path ? 'file' : 'search'} className="jr-evidence__icon" />
      <span className="jr-evidence__body">
        {isSafeHttpUrl(e.url) ? (
          <a href={e.url} target="_blank" rel="noopener noreferrer">
            {e.label}
            <span className="jr-sr-only"> (opens GitHub in a new tab)</span>
          </a>
        ) : (
          <span className="jr-evidence__label">{e.label}</span>
        )}
        {e.snippet ? <code className="jr-code jr-snippet">{e.snippet}</code> : null}
      </span>
    </li>
  );
}

/* ----------------------------- dial ----------------------------- */

export interface DialProps {
  value: number;
  status: FindingStatus;
  /** Accessible sentence, e.g. "Readiness 72 out of 100". */
  label: string;
  caption: string;
  size?: 'lg' | 'md';
}

/** Tactile instrument dial: brass bezel, recessed well, 50 ticks lit up to the value, glowing arc and a serif numeral. */
export function Dial({ value, status, label, caption, size = 'lg' }: DialProps) {
  const shown = useCountUp(value);
  const uid = useId().replace(/:/g, '');
  const ticks = 50;
  const lit = Math.round((shown / 100) * ticks);
  const r = 70;
  const circumference = 2 * Math.PI * r;
  return (
    <div className={`jr-dial jr-dial--${size}`} data-status={status}>
      <svg viewBox="0 0 200 200" className="jr-dial__svg" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id={`bezel-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" style={{ stopColor: 'var(--jr-brass-200)' }} />
            <stop offset="30%" style={{ stopColor: 'var(--jr-brass-400)' }} />
            <stop offset="58%" style={{ stopColor: 'var(--jr-brass-600)' }} />
            <stop offset="80%" style={{ stopColor: 'var(--jr-brass-300)' }} />
            <stop offset="100%" style={{ stopColor: 'var(--jr-brass-500)' }} />
          </linearGradient>
          <radialGradient id={`well-${uid}`} cx="50%" cy="42%" r="62%">
            <stop offset="0%" style={{ stopColor: 'var(--jr-dial-well-0)' }} />
            <stop offset="70%" style={{ stopColor: 'var(--jr-dial-well-1)' }} />
            <stop offset="100%" style={{ stopColor: 'var(--jr-dial-well-2)' }} />
          </radialGradient>
          <linearGradient id={`gloss-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" style={{ stopColor: 'var(--jr-dial-gloss)', stopOpacity: 'var(--jr-dial-gloss-opacity)' as unknown as number }} />
            <stop offset="100%" style={{ stopColor: 'var(--jr-dial-gloss)', stopOpacity: 0 }} />
          </linearGradient>
        </defs>
        <circle cx="100" cy="100" r="97" className="jr-dial__shadow" />
        <circle cx="100" cy="100" r="95" fill={`url(#bezel-${uid})`} />
        <circle cx="100" cy="100" r="86" className="jr-dial__groove" />
        <circle cx="100" cy="100" r="84" fill={`url(#well-${uid})`} />
        <g className="jr-dial__ticks">
          {Array.from({ length: ticks }, (_, i) => {
            const a = (i / ticks) * 2 * Math.PI - Math.PI / 2;
            const major = i % 5 === 0;
            const r1 = major ? 74 : 77;
            const r2 = 81;
            return (
              <line key={i} x1={100 + r1 * Math.cos(a)} y1={100 + r1 * Math.sin(a)} x2={100 + r2 * Math.cos(a)} y2={100 + r2 * Math.sin(a)}
                className={i < lit ? 'is-lit' : undefined} strokeWidth={major ? 2.2 : 1.4} />
            );
          })}
        </g>
        <circle cx="100" cy="100" r={r} className="jr-dial__track" fill="none" strokeWidth="7" />
        <circle cx="100" cy="100" r={r} className="jr-dial__fill" fill="none" strokeWidth="7" strokeLinecap="round"
          strokeDasharray={circumference} strokeDashoffset={circumference * (1 - shown / 100)} transform="rotate(-90 100 100)" />
        <ellipse cx="100" cy="62" rx="62" ry="34" fill={`url(#gloss-${uid})`} />
      </svg>
      <p className="jr-dial__readout">
        <span className="jr-dial__num" aria-hidden="true">{shown}</span>
        <span className="jr-dial__caption" aria-hidden="true">{caption}</span>
        <span className="jr-sr-only">{label}</span>
      </p>
    </div>
  );
}

/* ----------------------------- score card ----------------------------- */

export interface ScoreCardViewProps { scorecard: ScoreCard; pack: RulePack; repoLabel: string; scannedAt: string }

/** "Repository readiness snapshot": dial + verdict badge + counts + caveats, on a tilted brass-trimmed plate. */
export function ScoreCardView({ scorecard, pack, repoLabel, scannedAt }: ScoreCardViewProps) {
  const verdict = VERDICT_META[scorecard.verdict];
  const plate = useRef<HTMLElement>(null);
  useTilt(plate, 3);
  const when = Number.isFinite(Date.parse(scannedAt)) ? new Date(scannedAt).toLocaleString() : scannedAt;
  return (
    <section ref={plate} className="jr-plate jr-scorecard" aria-labelledby="score-h" data-status={verdict.status}>
      <div className="jr-plate__inner">
        <h2 id="score-h" className="jr-scorecard__title">Repository readiness snapshot</h2>
        <p className="jr-scorecard__sub">{repoLabel} against {pack.name}</p>
        <Dial value={scorecard.readinessScore} status={verdict.status} caption="readiness" label={`Readiness score ${scorecard.readinessScore} out of 100`} />
        <p className="jr-verdict">
          <StatusBadge status={verdict.status} word={verdict.word} icon={STATUS_ICON[verdict.status]} size="lg" caps={false} />
        </p>
        <ul className="jr-counts" aria-label="Findings by status">
          {(['fail', 'warn', 'unknown', 'pass'] as const).map((s) => (
            <li key={s} data-status={s} className="jr-count">
              <span className="jr-count__n">{scorecard.counts[s]}</span>
              <span className="jr-count__w">{STATUS_META[s].word.toLowerCase()}</span>
            </li>
          ))}
        </ul>
        <p className="jr-scorecard__how">
          Checks selected repository-level requirements. Blockers weigh 3, warnings 1; info rules and unknown checks are not scored, and an
          unknown is never counted as a pass. Scanned {when}.
        </p>
        <ul className="jr-caveats" aria-label="Caveats">{scorecard.caveats.map((c) => <li key={c}>{c}</li>)}</ul>
      </div>
    </section>
  );
}

/* ----------------------------- judge view ----------------------------- */

export interface JudgeViewProps { items: JudgeViewItem[] }

/** The 4 "first 2 minutes" questions as lamp tiles. */
export function JudgeView({ items }: JudgeViewProps) {
  const yes = items.filter((i) => i.answer === 'yes').length;
  return (
    <section className="jr-panel jr-judgeview" aria-labelledby="judge-h" id="judge-view">
      <div className="jr-panel__head">
        <h2 id="judge-h">The judge's first 2 minutes</h2>
        <p className="jr-panel__meta">{yes} of {items.length} answered yes</p>
      </div>
      <p className="jr-panel__lede">What a judge tries before reading any code. Each lamp is worked out from your README, manifests and repository metadata.</p>
      <ul className="jr-judge-grid">
        {items.map((i) => {
          const a = ANSWER_META[i.answer];
          return (
            <li key={i.id} className="jr-judge-tile" data-answer={i.answer} data-status={a.status}>
              <p className="jr-judge-tile__answer jr-status"><span className="jr-lamp jr-lamp--sm" aria-hidden="true"><Icon name={a.icon} /></span>{a.word}</p>
              <p className="jr-judge-tile__question">{i.question}</p>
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
const GROUP_NOTES: Readonly<Record<Severity, string>> = {
  blocker: 'Required by the rules. Each one can make a submission ineligible.',
  warning: 'Recommended. These affect how judges score you.',
  info: 'Helpful extras. Not scored.',
};
const STATUS_ORDER: readonly FindingStatus[] = ['fail', 'warn', 'unknown', 'pass'];

/** Grouped by severity; within group: fail, warn, unknown, pass. Each row is a <details> widget showing the rule, status,
 *  one-line reason, where the evidence was (or was not) found, and how to fix it. */
export function FindingsList({ findings }: FindingsListProps) {
  const groups: Severity[] = ['blocker', 'warning', 'info'];
  return (
    <section className="jr-panel" aria-labelledby="findings-h" id="rules">
      <div className="jr-panel__head">
        <h2 id="findings-h">Rule compliance</h2>
        <p className="jr-panel__meta">{findings.length} checks</p>
      </div>
      <p className="jr-panel__lede">Every check names the rule, its status, where it looked and how to fix it. Open a row for the full evidence.</p>
      {groups.map((g) => {
        const rows = findings
          .map((f, i) => ({ f, i }))
          .filter((x) => x.f.severity === g)
          .sort((a, b) => STATUS_ORDER.indexOf(a.f.status) - STATUS_ORDER.indexOf(b.f.status) || a.i - b.i)
          .map((x) => x.f);
        if (rows.length === 0) return null;
        const attention = rows.filter((f) => f.status !== 'pass').length;
        return (
          <div key={g} className="jr-finding-group" data-severity={g}>
            <h3 className="jr-finding-group__title">
              {GROUP_TITLES[g]} <span className="jr-finding-group__count">{attention === 0 ? 'all clear' : `${attention} need attention`}</span>
            </h3>
            <p className="jr-finding-group__note">{GROUP_NOTES[g]}</p>
            <ul className="jr-finding-list">
              {rows.map((f) => (
                <li key={f.ruleId} data-status={f.status} className="jr-finding">
                  <details>
                    <summary>
                      <StatusBadge status={f.status} size="sm" />
                      <span className="jr-finding__title">{f.title} <code className="jr-rule-id">{f.ruleId}</code></span>
                      <span className="jr-finding__reason">{f.message}</span>
                      <WhereLine f={f} />
                      {f.status !== 'pass' && f.fixHint ? <span className="jr-finding__fix"><strong>Fix:</strong> {f.fixHint}</span> : null}
                      <Icon name="arrow-left" className="jr-finding__chev" />
                      <span className="jr-sr-only"> (show details)</span>
                    </summary>
                    <div className="jr-finding__body">
                      <dl className="jr-facts">
                        <div><dt>Rule</dt><dd><code className="jr-rule-id">{f.ruleId}</code> {f.description}</dd></div>
                        {f.evidence.length > 0 ? (
                          <div>
                            <dt>Evidence</dt>
                            <dd><ul className="jr-evidence-list">{f.evidence.map((e, i) => <EvidenceItem key={`${e.label}-${i}`} e={e} />)}</ul></dd>
                          </div>
                        ) : null}
                        {f.lookedIn.length > 0 ? (
                          <div>
                            <dt>{f.evidence.length > 0 ? 'Checked' : 'Looked in (nothing found)'}</dt>
                            <dd><ul className="jr-looked">{f.lookedIn.map((l) => <li key={l}>{l}</li>)}</ul></dd>
                          </div>
                        ) : null}
                        {f.status !== 'pass' && f.fixHint ? <div className="jr-facts__fix"><dt>How to fix</dt><dd>{f.fixHint}</dd></div> : null}
                        <div><dt>Why it matters</dt><dd>{f.whyItMatters}</dd></div>
                        <div><dt>Source</dt><dd className="jr-muted">{f.sourceNote}</dd></div>
                      </dl>
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}

/** One line naming where the evidence is (files / commits), or where the check looked when nothing was found. */
function WhereLine({ f }: { f: Finding }) {
  const places = [...new Set(f.evidence.filter((e) => e.path || /^commit [0-9a-f]{7}/.test(e.label)).map((e) => e.label))];
  const text = places.length > 0
    ? `Found in: ${places.slice(0, 3).join(', ')}${places.length > 3 ? ', ...' : ''}`
    : `Looked in: ${f.lookedIn.slice(0, 3).join(', ') || 'the files that were read'}`;
  return (
    <span className="jr-finding__where">
      <Icon name={places.length > 0 ? 'file' : 'search'} />
      {text}
    </span>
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
const toolName = (id: string): string => (id === 'other' ? 'Other AI tool' : AI_TOOLS.find((t) => t.id === id)?.label ?? id);

/** Lists AI signals with evidence. Always renders NO_AI_SIGNAL_DISCLAIMER visibly (not only for screen readers). */
export function AiSignalsPanel({ facts }: AiSignalsPanelProps) {
  const byTool = new Map<string, AiSignal[]>();
  for (const s of facts.aiSignals) byTool.set(s.tool, [...(byTool.get(s.tool) ?? []), s]);
  return (
    <section className="jr-panel jr-ai" aria-labelledby="ai-h" id="ai-signals">
      <div className="jr-panel__head">
        <h2 id="ai-h">AI-use signals</h2>
        <p className="jr-panel__meta">{byTool.size} tool{byTool.size === 1 ? '' : 's'} seen</p>
      </div>
      {byTool.size === 0 ? (
        <p className="jr-empty">No AI-tool signals were found in the commits, config files or README that were read.</p>
      ) : (
        <ul className="jr-ai-list">
          {[...byTool.entries()].map(([tool, signals]) => (
            <li key={tool} className="jr-ai-tool">
              <p className="jr-ai-tool__name"><Icon name="spark" />{toolName(tool)}</p>
              <ul className="jr-chips">
                {signals.map((s) => (
                  <li key={`${s.kind}-${s.commitSha ?? s.path ?? s.evidence}`} className="jr-chip">
                    <span className="jr-chip__kind">{KIND_LABEL[s.kind]}</span>
                    <code className="jr-chip__ev">{s.evidence}</code>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
      <p className="jr-disclaimer"><Icon name="bang" />{NO_AI_SIGNAL_DISCLAIMER}</p>
    </section>
  );
}

/* ----------------------------- copy + disclosure ----------------------------- */

export interface CopyButtonProps { text: string; label: string; variant?: 'default' | 'primary'; copiedLabel?: string }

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
export function CopyButton({ text, label, variant = 'default', copiedLabel = 'Copied' }: CopyButtonProps) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const onClick = (): void => {
    void copyText(text).then((ok) => {
      setStatus(ok ? 'copied' : 'failed');
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setStatus('idle'), 2600);
    });
  };
  return (
    <span className="jr-copy">
      <button type="button" className={`jr-btn jr-btn--copy${variant === 'primary' ? ' jr-btn--primary' : ''}`} data-state={status} onClick={onClick}>
        <span className="jr-btn--copy__icon"><Icon name={status === 'copied' ? 'check' : 'copy'} /></span>
        <span>{status === 'copied' ? copiedLabel : label}</span>
      </button>
      <span aria-live="polite" className="jr-sr-only">
        {status === 'copied' ? 'Copied to clipboard' : status === 'failed' ? 'Copy failed. Select the text and copy it manually.' : ''}
      </span>
      {status === 'failed' ? <span className="jr-field-error"> Copy failed. Select the text and copy it manually.</span> : null}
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

/** Disclosure draft as a "docket sheet": highlighted placeholders + copy button. */
export function DisclosurePanel({ draft }: DisclosurePanelProps) {
  const n = draft.placeholders.length;
  return (
    <section className="jr-panel jr-disclosure" aria-labelledby="disc-h" id="disclosure">
      <div className="jr-panel__head">
        <h2 id="disc-h">Disclosure draft</h2>
        <CopyButton text={draft.markdown} label="Copy markdown" variant="primary" copiedLabel="Copied markdown" />
      </div>
      <p className="jr-panel__lede">
        {n === 0
          ? 'Every section was filled from detected facts. Read it before you paste it into your README or Devpost.'
          : `${n} item${n === 1 ? '' : 's'} need your input: replace each highlighted [[FILL IN: ...]] with a true statement before you paste it.`}{' '}
        Nothing here is invented: anything Judge-Ready could not see is left as a placeholder.
      </p>
      <div className="jr-sheet">
        <pre className="jr-code jr-sheet__text" tabIndex={0} aria-label="Disclosure draft in markdown">
          {highlightPlaceholders(draft.markdown).map((part, i) =>
            part.placeholder ? <mark key={i} className="jr-placeholder">{part.text}</mark> : <span key={i}>{part.text}</span>,
          )}
        </pre>
      </div>
    </section>
  );
}

/** The prominent "your disclosure is ready" strip near the top of Results. */
export function DisclosureCallout({ draft }: { draft: DisclosureDraft }) {
  const n = draft.placeholders.length;
  return (
    <section className="jr-callout" aria-labelledby="callout-h">
      <div className="jr-callout__text">
        <h2 id="callout-h" className="jr-callout__title">Your disclosure draft is ready</h2>
        <p className="jr-callout__body">
          AI tools, third-party libraries, limitations and event-window work, written from what the scan found.{' '}
          {n === 0 ? 'No gaps left to fill.' : `${n} placeholder${n === 1 ? '' : 's'} to fill in before you paste.`}{' '}
          <a href="#disclosure">Read it first</a>
        </p>
      </div>
      <CopyButton text={draft.markdown} label="Copy disclosure draft" variant="primary" copiedLabel="Copied to clipboard" />
    </section>
  );
}

/* ----------------------------- errors + limitations + footer ----------------------------- */

type ErrorAction = (typeof ERROR_COPY)[keyof typeof ERROR_COPY]['action'];
export interface ErrorBannerProps { error: JudgeReadyError; onAction: (action: ErrorAction) => void }

const ACTION_LABEL: Readonly<Record<ErrorAction, string>> = {
  retry: 'Try again',
  'use-sample': 'Open a sample report instead',
  'edit-url': 'Edit the URL',
  'add-token': 'Add a token',
};

/** role="alert". Shows ERROR_COPY title/body; for rate-limited also shows local reset time from error.resetAt. */
export function ErrorBanner({ error, onAction }: ErrorBannerProps) {
  const copy = ERROR_COPY[error.code];
  const reset = error.code === 'rate-limited' && error.resetAt && Number.isFinite(Date.parse(error.resetAt)) ? new Date(error.resetAt) : null;
  const detail = (error.code === 'github-error' || error.code === 'network') && error.message ? error.message : null;
  return (
    <div role="alert" className="jr-error" id="scan-error" data-status="fail">
      <span className="jr-lamp jr-lamp--sm" aria-hidden="true"><Icon name="cross" /></span>
      <div className="jr-error__body">
        <p className="jr-error__title">{copy.title}</p>
        <p>{copy.body}</p>
        {reset ? <p>The limit resets at {reset.toLocaleTimeString()} (your local time).</p> : null}
        {detail ? <p className="jr-muted">{detail}</p> : null}
      </div>
      <button type="button" className="jr-btn" onClick={() => onAction(copy.action)}>{ACTION_LABEL[copy.action]}</button>
    </div>
  );
}

/** Honest product limitations (inside the footer on every screen). */
export function LimitationsNote() {
  return (
    <aside className="jr-limitations" aria-label="Limitations of Judge-Ready">
      <h2>What Judge-Ready cannot tell you</h2>
      <ul>{PRODUCT_LIMITATIONS.map((l) => <li key={l}>{l}</li>)}</ul>
    </aside>
  );
}

/** One honest line shown on every screen. */
export const FOOTER_LIMITATIONS_LINE =
  'Judge-Ready checks selected repository-level requirements from what it can read. It can be wrong, it is not affiliated with any hackathon, and no AI signal found does not prove no AI was used.';

/** Footer on every screen: limitations line, full list, privacy facts and the clear-cache control. */
export function SiteFooter() {
  const [cleared, setCleared] = useState<string>('');
  return (
    <footer className="jr-footer">
      <div className="jr-footer__inner">
        <p className="jr-footer__line">{FOOTER_LIMITATIONS_LINE}</p>
        <details className="jr-footer__more">
          <summary>All limitations and privacy details</summary>
          <LimitationsNote />
          <div className="jr-privacy">
            <h2>What leaves your browser</h2>
            <ul>
              <li>Three read-only requests to <code>api.github.com</code> per scan: repository metadata, the latest 100 commits, and the file tree.</li>
              <li>Up to 25 file downloads from <code>raw.githubusercontent.com</code>, never with your token.</li>
              <li>Your optional token goes only to <code>api.github.com</code> and is forgotten when the scan ends.</li>
              <li>Nothing else: no analytics, no cookies, no fonts or scripts from other sites. Bundled samples make no requests at all.</li>
              <li>Fetched files are cached in this tab's memory for up to an hour so "Check again" is cheaper. They are never written to browser storage and disappear when you close or reload the tab.</li>
            </ul>
          </div>
        </details>
        <p className="jr-footer__actions">
          <button
            type="button"
            className="jr-btn jr-btn--quiet"
            onClick={() => {
              const n = clearSnapshotCache();
              setCleared(n === 0 ? 'The cache was already empty.' : `Cleared ${n} cached repositor${n === 1 ? 'y' : 'ies'} from memory.`);
            }}
          >
            Clear cache{cachedSnapshotCount() > 0 ? ` (${cachedSnapshotCount()})` : ''}
          </button>
          <span role="status" className="jr-footer__status">{cleared}</span>
        </p>
      </div>
    </footer>
  );
}
