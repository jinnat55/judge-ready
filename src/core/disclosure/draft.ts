import type { DisclosureDraft, RepoFacts, RepoSnapshot, RulePack } from '../types';
import { notImplemented } from '../errors';

/**
 * Generate a copy-paste markdown disclosure block from detected facts. Deterministic. Uses placeholder() from config.ts
 * for anything not detected; every placeholder is also listed in `placeholders`.
 *
 * Output markdown (exact structure; section titles fixed):
 *
 *   ## Disclosures
 *
 *   ### AI tools used
 *   - If AI signals (non readme-mention) found: one bullet per tool label: "- <label>: [[FILL IN: what you used it for]]"
 *     followed by "_Detected from: <kinds joined>_".
 *   - Else: "[[FILL IN: list AI tools you used and what for, or state that no AI tools were used]]"
 *
 *   ### Third-party libraries
 *   - Runtime deps sorted by name: "- `<name>` (<version or 'unversioned'>), <ecosystem>". Max 30, then "- …and N more (see <manifest>)".
 *   - External services (externalApiCalls hosts/SDKs): "- Service: <host>".
 *   - If none: "[[FILL IN: libraries, APIs, assets and datasets you used, with links and licenses]]"
 *
 *   ### Known limitations
 *   - If README has a limitations section: "See [Known limitations](#<slug>) in this README." plus its first 3 bullets.
 *   - Else: three bullets: "- [[FILL IN: what does not work yet]]", "- [[FILL IN: what was mocked or hard-coded]]",
 *     "- [[FILL IN: data, scale or platform limits]]".
 *
 *   ### Built during <pack.event.name>
 *   - If pack dates: "Work in this repository was done between <start date> and <end date> (YYYY-MM-DD)." else
 *     "Work in this repository was done between [[FILL IN: start date]] and [[FILL IN: end date]]."
 *   - If commitsBeforeWindow > 0: "- Pre-existing work: [[FILL IN: what existed before the event]]".
 *   - Always: "- Commit history: <first> to <last> (<n> commits checked)." when commits exist.
 *
 * Section.complete = body has no "[[FILL IN:".
 * Never include secret values, env var values or the token.
 * TODO(sonnet): implement.
 */
export function buildDisclosureDraft(facts: RepoFacts, snapshot: RepoSnapshot, pack: RulePack): DisclosureDraft {
  return notImplemented(`buildDisclosureDraft(${facts.readmePath}, ${snapshot.sha}, ${pack.id})`);
}
