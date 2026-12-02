import type { AnalyzerFn } from '../types';
import { notImplemented } from '../errors';

/** Strong: an honest-limitations heading. */
export const LIMITATIONS_HEADING_RE = /\b(limitations?|known (issues|limitations|bugs)|caveats|constraints|trade-?offs|what (doesn'?t|does not) work|shortcomings|disclaimers?)\b/i;
/** Weak: forward-looking headings that often hide limitations. */
export const FUTURE_HEADING_RE = /\b(future (work|improvements|plans)|what'?s next|roadmap|next steps|todo)\b/i;

/**
 * Rule check ("honest limitations section").
 * - pass: a LIMITATIONS_HEADING section whose body has >= 2 list items OR >= 25 words.
 * - warn: limitations heading with a thinner body, OR only a FUTURE_HEADING section.
 * - fail: neither.
 * Evidence: the section.
 * TODO(sonnet): implement.
 */
export const checkLimitations: AnalyzerFn = (ctx) => notImplemented(`checkLimitations(${ctx.rule.id})`);
