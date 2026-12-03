import type { ScanProgress, ScanStage } from '../../core/types';
import type { SafeCheckInput } from '../state';
import { BrandMark, Icon, ThemeToggle } from '../components';

export interface ScanningScreenProps {
  input: SafeCheckInput;
  progress: ScanProgress;
  onCancel: () => void;
}

/** Ordered visible steps and their labels. FINAL copy. */
export const SCAN_STEPS: ReadonlyArray<{ stage: ScanStage; label: string }> = [
  { stage: 'resolving', label: 'Reading the link' },
  { stage: 'fetching-metadata', label: 'Opening the repository' },
  { stage: 'fetching-commits', label: 'Reading commit history' },
  { stage: 'fetching-tree', label: 'Listing files' },
  { stage: 'fetching-files', label: 'Reading key files' },
  { stage: 'analyzing', label: 'Checking the rules' },
];

/** Short, human label for what is being checked. */
function targetLabel(input: SafeCheckInput): string {
  if (input.kind === 'fixture') return input.fixtureId === 'sample-weak' ? 'the quick-notes sample' : 'the trail-buddy sample';
  const m = /github\.com\/([^/\s]+\/[^/\s#?]+)/i.exec(input.url);
  return m?.[1]?.replace(/\.git$/i, '') ?? input.url;
}

/**
 * Screen 2: a stack of "case papers" being read, a step list with lamps, file counter during fetching-files,
 * "Served from cache" chip, Cancel. A polite live region announces the current step (not every file).
 */
export function ScanningScreen({ input, progress, onCancel }: ScanningScreenProps) {
  const currentIndex = progress.stage === 'done' ? SCAN_STEPS.length : SCAN_STEPS.findIndex((s) => s.stage === progress.stage);
  const current = SCAN_STEPS[Math.max(0, Math.min(currentIndex, SCAN_STEPS.length - 1))];
  const cached = progress.fromCache === true;
  return (
    <main className="jr-screen jr-scanning">
      <header className="jr-topbar">
        <BrandMark compact />
        <ThemeToggle />
      </header>
      <div className="jr-plate jr-scan-card">
        <div className="jr-plate__inner jr-scan-card__inner">
          <div className="jr-papers" aria-hidden="true">
            <span className="jr-papers__sheet" />
            <span className="jr-papers__sheet" />
            <span className="jr-papers__sheet">
              <span className="jr-papers__line" /><span className="jr-papers__line" /><span className="jr-papers__line" />
              <span className="jr-papers__line" /><span className="jr-papers__line" />
              <span className="jr-papers__scan" />
            </span>
          </div>
          <div className="jr-scan-card__body">
            <h1 className="jr-scan-card__title">Checking <span className="jr-scan-card__target">{targetLabel(input)}</span></h1>
            <p className="jr-help">{input.kind === 'fixture' ? 'Bundled sample: no network requests are made.' : 'Reading the repository the way a judge would: README first, then the files that matter.'}</p>
            <p className="jr-sr-only" role="status" aria-live="polite">
              {cached ? 'Served from cache. ' : ''}{currentIndex >= SCAN_STEPS.length ? 'Finishing up.' : `Step ${currentIndex + 1} of ${SCAN_STEPS.length}: ${current?.label ?? ''}.`}
            </p>
            <ol className="jr-steps">
              {SCAN_STEPS.map((s, i) => {
                const state = i < currentIndex ? 'done' : i === currentIndex ? 'current' : 'pending';
                return (
                  <li key={s.stage} className="jr-step" data-state={state} aria-current={state === 'current' ? 'step' : undefined}>
                    <span className="jr-step__lamp" aria-hidden="true">{state === 'done' ? <Icon name="check" /> : null}</span>
                    <span className="jr-step__label">{s.label}</span>
                    <span className="jr-sr-only">{state === 'done' ? ' (done)' : state === 'current' ? ' (in progress)' : ' (waiting)'}</span>
                    {s.stage === 'fetching-files' && progress.filesTotal ? <span className="jr-step__count"> {progress.filesFetched ?? 0} / {progress.filesTotal} files</span> : null}
                  </li>
                );
              })}
            </ol>
            <div className="jr-actions">
              {cached ? <p className="jr-chip jr-chip--cache">Served from cache</p> : null}
              <button type="button" className="jr-btn" onClick={onCancel}>Cancel</button>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
