import type { AiSignal, AnalyzerFn, RepoSnapshot } from '../types';
import { notImplemented } from '../errors';

/**
 * Collect AI-usage signals (uses data/aiTools.ts):
 *  - 'co-author-trailer': trailers with key /^co-authored-by$/i whose value matches an AI_TOOLS[].coAuthor.
 *  - 'bot-author': commits whose authorLogin matches AI_TOOLS[].botLogin (generic bots like dependabot are NOT AI).
 *  - 'generated-footer': any message line matching GENERATED_FOOTERS.
 *  - 'config-file': tree blobs whose path equals an AI_CONFIG_FILES path (case-insensitive) or starts with it + '/'.
 *  - 'readme-mention': AI_TOOLS[].mention in README text (one signal per tool).
 * De-duplicate: at most ONE signal per (tool, kind); keep the newest commit's evidence. evidence <= 120 chars.
 * Sort: co-author-trailer, bot-author, generated-footer, config-file, readme-mention.
 * TODO(sonnet): implement.
 */
export function extractAiSignals(snapshot: RepoSnapshot, readmeText: string): AiSignal[] {
  return notImplemented(`extractAiSignals(${snapshot.repo.repo}, ${readmeText.length})`);
}

/**
 * Informational check. message MUST end with NO_AI_SIGNAL_DISCLAIMER (config.ts) in every case.
 * - pass: >= 1 commit/config signal (lists tools: "Signals for Claude, Copilot found in 14 commits.").
 * - unknown: only readme-mention signals or none.
 * Evidence: up to 5 signals (label = kind + tool, snippet = evidence).
 * TODO(sonnet): implement.
 */
export const checkAiSignals: AnalyzerFn = (ctx) => notImplemented(`checkAiSignals(${ctx.rule.id})`);
