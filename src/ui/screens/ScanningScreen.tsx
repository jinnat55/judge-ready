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
 * Cancel button. Progress region is aria-live="polite". TODO(sonnet/opus-design): visuals per DESIGN.md.
 */
export function ScanningScreen({ input, progress, onCancel }: ScanningScreenProps) {
  const label = input.kind === 'url' ? input.url : input.fixtureId;
  return (
    <main className="jr-screen jr-scanning">
      <h1>Checking {label}</h1>
      <ol aria-live="polite">
        {SCAN_STEPS.map((s) => <li key={s.stage} aria-current={progress.stage === s.stage ? 'step' : undefined}>{s.label}</li>)}
      </ol>
      {progress.filesTotal ? <p>{progress.filesFetched ?? 0} / {progress.filesTotal} files</p> : null}
      <button type="button" className="jr-btn" onClick={onCancel}>Cancel</button>
    </main>
  );
}
