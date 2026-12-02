import type { CheckInput, CheckReport, ScanProgress } from './types';
import { notImplemented } from './errors';

export interface RunCheckOptions {
  signal?: AbortSignal;
  onProgress?: (p: ScanProgress) => void;
  /** Injected for tests. */
  fetchImpl?: typeof fetch;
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
 * TODO(sonnet): implement.
 */
export async function runCheck(input: CheckInput, opts: RunCheckOptions = {}): Promise<CheckReport> {
  return notImplemented(`runCheck(${input.kind}, ${input.packId})`);
}
