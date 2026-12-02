import type { CheckInput, CheckReport, RateLimitInfo, RepoSnapshot, ScanProgress } from './types';
import { JudgeReadyError } from './errors';
import { getPack } from '../rules';
import { runRules } from './rules/engine';
import { buildFacts } from './facts/buildFacts';
import { buildScoreCard } from './scorecard/scorecard';
import { buildDisclosureDraft } from './disclosure/draft';
import { redactSnapshot } from './analyzers/secrets';
import { loadFixture } from './fixtures/loadFixture';
import { parseRepoUrl } from './github/parseRepoUrl';
import { fetchSnapshot } from './github/fetchSnapshot';

export interface RunCheckOptions {
  signal?: AbortSignal;
  onProgress?: (p: ScanProgress) => void;
  /** Injected for tests. */
  fetchImpl?: typeof fetch;
  /** Delay between the simulated stages of a fixture scan (default 150 ms; tests pass 0). */
  fixtureDelayMs?: number;
}

/**
 * The single entry point the UI calls. Steps:
 *  1. pack = getPack(input.packId)                                   (throws unknown-pack / invalid-pack)
 *  2. onProgress({stage:'resolving'})
 *     input.kind === 'url'     -> ref = parseRepoUrl(input.url); {snapshot, rateLimit} = await fetchSnapshot(ref, {token, signal, onProgress, fetchImpl})
 *     input.kind === 'fixture' -> snapshot = loadFixture(input.fixtureId); rateLimit = null
 *     (fixture scans still emit each stage with ~150 ms delay so the Scanning screen is visible in demos; respect signal)
 *  3. onProgress({stage:'analyzing'}); facts = buildFacts(snapshot, pack)
 *  4. findings = runRules(pack, snapshot, facts)
 *  5. scorecard = buildScoreCard(findings, facts, snapshot, pack)
 *  6. disclosure = buildDisclosureDraft(facts, snapshot, pack)
 *  7. onProgress({stage:'done'}); return CheckReport (input with token REMOVED: `{...input, token: undefined}`).
 * Throws only JudgeReadyError (wrap unexpected errors as 'github-error' only if they came from fetch layer; otherwise rethrow).
 * The drill is NOT generated here (lazy, when the user opens the Drill screen).
 */
export async function runCheck(input: CheckInput, opts: RunCheckOptions = {}): Promise<CheckReport> {
  const emit = (p: ScanProgress): void => opts.onProgress?.(p);
  const guard = (): void => {
    if (opts.signal?.aborted) throw new JudgeReadyError('aborted', 'The scan was cancelled.');
  };

  const pack = getPack(input.packId);
  guard();
  emit({ stage: 'resolving' });

  let snapshot: RepoSnapshot;
  let rateLimit: RateLimitInfo | null = null;
  if (input.kind === 'url') {
    const ref = parseRepoUrl(input.url);
    const res = await fetchSnapshot(ref, {
      token: input.token,
      signal: opts.signal,
      onProgress: opts.onProgress,
      fetchImpl: opts.fetchImpl,
    });
    snapshot = res.snapshot;
    rateLimit = res.rateLimit;
  } else {
    const delay = opts.fixtureDelayMs ?? 150;
    snapshot = loadFixture(input.fixtureId);
    const total = Object.keys(snapshot.files).length;
    for (const stage of ['fetching-metadata', 'fetching-commits', 'fetching-tree'] as const) {
      await sleep(delay, opts.signal);
      emit({ stage });
    }
    await sleep(delay, opts.signal);
    emit({ stage: 'fetching-files', filesFetched: total, filesTotal: total });
  }
  guard();

  emit({ stage: 'analyzing', ...(snapshot.source === 'cache' ? { fromCache: true } : {}) });
  if (input.kind === 'fixture') await sleep(opts.fixtureDelayMs ?? 150, opts.signal);
  const facts = buildFacts(snapshot, pack);
  const findings = runRules(pack, snapshot, facts);
  const scorecard = buildScoreCard(findings, facts, snapshot, pack);
  const disclosure = buildDisclosureDraft(facts, snapshot, pack);
  guard();
  emit({ stage: 'done', fromCache: snapshot.source === 'cache' ? true : undefined });

  // Never keep the token in the report.
  const safeInput: CheckInput = input.kind === 'url' ? { kind: 'url', url: input.url, packId: input.packId } : input;
  return { input: safeInput, snapshot: redactSnapshot(snapshot), facts, pack, findings, scorecard, disclosure, rateLimit };
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new JudgeReadyError('aborted', 'The scan was cancelled.'));
    if (ms <= 0) return resolve();
    const onAbort = (): void => {
      clearTimeout(timer);
      reject(new JudgeReadyError('aborted', 'The scan was cancelled.'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}
