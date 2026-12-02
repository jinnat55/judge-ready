import type { Question, RepoFacts, RepoSnapshot } from '../types';
import { notImplemented } from '../errors';

export interface GenerateOptions {
  /** Defaults to hashString(`${DRILL_SEED_SALT}:${owner}/${repo}@${sha}`). */
  seed?: number;
  /** Defaults to DRILL_MAX_QUESTIONS. */
  max?: number;
}

/**
 * Deterministically generate multiple-choice questions from facts. NO LLM, NO network.
 *
 * Generators (each yields 0..n candidates; ids `${category}:${key}`):
 *  - entry-point (easy): "Which file is the entry point of this app?" correct = highest-confidence entry point path.
 *        distractors: other repo source paths from snapshot.files (prefer same extension), then GENERIC_POOLS.
 *  - framework (easy): "Which framework is this project built on?" correct = framework.primary.name.
 *  - build-tool (medium): "Which build tool bundles this project?" correct = framework.buildTool.name.
 *  - package-manager (easy): "Which package manager does this repo use?" correct = packageManagers[0].
 *  - dependency-purpose (medium, up to 3): "Which dependency is used for <DEP_PURPOSES[name]>?" for runtime deps in DEP_PURPOSES.
 *  - env-vars (medium, up to 2): "Which environment variable does <file> read?" correct = var name; distractors = other repo vars
 *        NOT read in that file, then GENERIC_POOLS. Alternative form when only 1 var: "Which variable must be set to run the app?"
 *  - external-api (hard, up to 2): "Which file calls <host>?" correct = first ref path; distractors = other source files.
 *        Or (if only 1 file) "Which external service does <file> call?" correct = host.
 *  - secrets-source (hard): only if a looksSecret env var exists: "Where does the app get <NAME>?" correct =
 *        'From environment variables'; distractors = the other GENERIC_POOLS['secrets-source'] entries (first 3 after
 *        shuffling with rng). explanation names the file that reads it.
 *  - run-command (easy): "How do you start this project locally?" correct = runCommands[0].command (prefer dev, then start).
 *  - license (easy): "What license is this project under?" correct = licenseInfo.spdxId ?? 'No license'.
 *
 * Candidate SELECTION is deterministic and seed-independent (sort inputs by path/name before picking "up to n"),
 * so question ids never depend on the seed; the rng only picks/shuffles distractors and option order.
 * Assembly: rng = createRng(seed). Every question MUST have 4 distinct options (case-insensitive); drop a candidate if
 * it cannot reach 4. Shuffle options with rng; record correctIndex. Order: interleave categories by CATEGORY_ORDER,
 * at most `max` questions, max 3 per category. explanation cites evidence: "Found in <path> (line N)."
 * Same input + seed => identical output (deep-equal).
 * TODO(sonnet): implement.
 */
export function generateQuestions(facts: RepoFacts, snapshot: RepoSnapshot, opts: GenerateOptions = {}): Question[] {
  return notImplemented(`generateQuestions(${facts.readmePath}, ${snapshot.sha}, ${opts.max ?? ''})`);
}

/**
 * Extension point (OUT OF MVP — do not implement). A future optional LLM provider could add free-form
 * "explain why" questions. It must be opt-in, run with a user-supplied key in memory only, and return Question[]
 * that satisfies the same invariants. Keep this interface; do not wire it into the UI in MVP.
 */
export interface QuestionProvider {
  id: string;
  label: string;
  generate(facts: RepoFacts, snapshot: RepoSnapshot, opts: GenerateOptions): Promise<Question[]>;
}
