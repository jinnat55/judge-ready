import type { AnalyzerFn } from '../types';
import { notImplemented } from '../errors';

/**
 * Check ("repository is public"). Added beyond the original 14 analyzers because generic-devpost requires it.
 * - pass when snapshot.source is 'github' or 'cache' (fetching without auth proves public; with a token the metadata
 *   `private` flag was false — fetchSnapshot rejects private repos).
 * - pass with message "Sample data (offline fixture)." when source is 'fixture'.
 * TODO(sonnet): implement.
 */
export const checkPublicRepo: AnalyzerFn = (ctx) => notImplemented(`checkPublicRepo(${ctx.rule.id})`);
