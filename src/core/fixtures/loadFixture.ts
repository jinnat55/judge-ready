import type { FixtureId, RepoSnapshot } from '../types';
import sampleWeak from './sample-weak.json';
import sampleStrong from './sample-strong.json';

/**
 * Offline sample snapshots bundled with the app (demo works without network / when rate-limited).
 * Hand-made, fictional repos ("example-team/quick-notes" weak, "example-team/trail-buddy" strong).
 * The weak sample's hard-coded value is a FAKE 24-char string that only matches the generic-assignment pattern.
 */
export const FIXTURES: Readonly<Record<FixtureId, { label: string; description: string }>> = {
  'sample-weak': { label: 'Weak sample (quick-notes)', description: 'Flask app with missing disclosures, a hard-coded key and a committed .env file.' },
  'sample-strong': { label: 'Strong sample (trail-buddy)', description: 'React + Vite app with complete README, disclosures and license.' },
};

const DATA: Readonly<Record<FixtureId, unknown>> = {
  'sample-weak': sampleWeak,
  'sample-strong': sampleStrong,
};

/**
 * Return a deep copy of a fixture snapshot typed as RepoSnapshot (source 'fixture'). FINAL.
 * JSON imports widen literal types, so the cast is checked by fixtures.test.ts instead.
 */
export function loadFixture(id: FixtureId): RepoSnapshot {
  const snap = structuredClone(DATA[id]) as RepoSnapshot;
  return { ...snap, source: 'fixture' };
}
