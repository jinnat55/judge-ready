import type { Finding, RepoFacts, RepoSnapshot, RulePack } from '../types';
import { notImplemented } from '../errors';

/**
 * Validate an untrusted pack object (bundled JSON or, later, user-pasted JSON). Checks:
 * required string fields; rules non-empty; unique rule ids (kebab-case /^[a-z0-9]+(-[a-z0-9]+)*$/);
 * severity in blocker|warning|info; analyzerId registered (isAnalyzerId); judgeView valid if present.
 * @returns the pack typed as RulePack.
 * @throws JudgeReadyError('invalid-pack') whose message lists EVERY problem found (joined by '; ').
 * TODO(sonnet): implement.
 */
export function validateRulePack(input: unknown): RulePack {
  return notImplemented(`validateRulePack(${typeof input})`);
}

/**
 * Run every rule of the pack, in pack order, against prebuilt facts.
 * For each rule: outcome = ANALYZERS[rule.analyzerId]({snapshot, facts, pack, rule}) inside try/catch;
 * on throw -> status 'unknown', message "This check could not run: <error.message>", evidence [].
 * Wrap into Finding (copy title, severity, fixHint, whyItMatters, sourceNote from rule).
 * Post-process evidence: if evidence.path is set and url is not, set
 *   url = `${GITHUB_WEB}/${owner}/${repo}/blob/${sha}/${path}` + (line ? `#L${line}` : '')
 * (skip for snapshot.source === 'fixture'). Truncate snippets to 160 chars.
 * TODO(sonnet): implement.
 */
export function runRules(pack: RulePack, snapshot: RepoSnapshot, facts: RepoFacts): Finding[] {
  return notImplemented(`runRules(${pack.id}, ${snapshot.repo.repo}, ${facts.readmePath})`);
}
