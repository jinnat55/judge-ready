import type { ScanProgress, ScanStage } from '../../core/types';
import type { SafeCheckInput } from '../state';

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

/**
 * Screen 2: step list with current step highlighted, file counter during fetching-files, "Served from cache" note,
 * Cancel button. A polite live region announces the current step (not every file).
 */
export function ScanningScreen({ input, progress, onCancel }: ScanningScreenProps) {
  const label = input.kind === 'url' ? input.url : `sample ${input.fixtureId}`;
  const currentIndex = progress.stage === 'done' ? SCAN_STEPS.length : SCAN_STEPS.findIndex((s) => s.stage === progress.stage);
  const current = SCAN_STEPS[Math.max(0, Math.min(currentIndex, SCAN_STEPS.length - 1))];
  const cached = progress.fromCache === true;
  return (
    <main className="jr-screen jr-scanning">
      <h1>Checking {label}</h1>
      <p className="jr-sr-only" role="status" aria-live="polite">
        {cached ? 'Served from cache. ' : ''}{currentIndex >= SCAN_STEPS.length ? 'Finishing up.' : `Step ${currentIndex + 1} of ${SCAN_STEPS.length}: ${current?.label ?? ''}.`}
      </p>
      <ol className="jr-steps">
        {SCAN_STEPS.map((s, i) => {
          const state = i < currentIndex ? 'done' : i === currentIndex ? 'current' : 'pending';
          return (
            <li key={s.stage} className="jr-step" data-state={state} aria-current={state === 'current' ? 'step' : undefined}>
              <span aria-hidden="true">{state === 'done' ? '✓ ' : state === 'current' ? '• ' : '○ '}</span>
              {s.label}
              <span className="jr-sr-only">{state === 'done' ? ' (done)' : state === 'current' ? ' (in progress)' : ' (waiting)'}</span>
              {s.stage === 'fetching-files' && progress.filesTotal ? <span className="jr-muted"> {progress.filesFetched ?? 0} / {progress.filesTotal} files</span> : null}
            </li>
          );
        })}
      </ol>
      {cached ? <p className="jr-chip">Served from cache</p> : null}
      <p><button type="button" className="jr-btn" onClick={onCancel}>Cancel</button></p>
    </main>
  );
}
