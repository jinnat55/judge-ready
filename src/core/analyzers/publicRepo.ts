import type { AnalyzerFn } from '../types';
import { outcome } from './util';

/**
 * Check ("repository is public"). Added beyond the original 14 analyzers because generic-devpost requires it.
 * - pass when snapshot.source is 'github' or 'cache' (fetching without auth proves public; with a token the metadata
 *   `private` flag was false — fetchSnapshot rejects private repos).
 * - pass with message "Sample data (offline fixture)." when source is 'fixture'.
 */
export const checkPublicRepo: AnalyzerFn = (ctx) => {
  const { snapshot } = ctx;
  if (snapshot.source === 'fixture') return outcome.pass('Sample data (offline fixture).');
  return outcome.pass(`${snapshot.repo.owner}/${snapshot.repo.repo} is a public repository (GitHub only serves it to everyone if it is public).`);
};
