import type { AnalyzerFn } from '../types';
import { notImplemented } from '../errors';

/** Headings that denote an AI-use disclosure section. */
export const AI_DISCLOSURE_HEADING_RE = /\b(ai|a\.i\.|artificial intelligence|llm|generative|copilot|disclos(ure|ures|ing)|tools used|how (we|i) built)\b/i;
/** Dedicated disclosure files (fetched by selectKeyFiles tier 5). */
export const AI_DISCLOSURE_FILE_RE = /(^|\/)(AI[_-]?(USE|USAGE|DISCLOSURE)|DISCLOSURES?)\.md$/i;

/**
 * Rule check ("AI use is disclosed"). Uses README sections, allDocsText(), AI_TOOLS[].mention,
 * NO_AI_USED_PATTERNS (data/aiTools.ts) and facts.aiSignals.
 * - pass: a disclosure section (heading match) or dedicated file exists AND it either names >= 1 AI tool or matches
 *         a NO_AI_USED pattern. Message lists the tools named.
 * - pass: an explicit "no AI used" statement anywhere, AND facts.aiSignals has no commit/config signals.
 * - warn: AI tools are named only in passing (no dedicated section/file).
 * - warn: "no AI used" statement exists BUT commit/config AI signals were found (contradiction; list them).
 * - fail: nothing found. If facts.aiSignals is non-empty, message must say e.g.
 *         "Commits show Claude co-authorship but the README has no AI disclosure."
 * Evidence: section/file; up to 3 AI signals.
 * TODO(sonnet): implement.
 */
export const checkAiDisclosure: AnalyzerFn = (ctx) => notImplemented(`checkAiDisclosure(${ctx.rule.id})`);
