import type { AnalyzerFn, ReadmeSection } from '../types';
import { countWords } from './readme';
import { outcome, sectionEvidence } from './util';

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
 */
export const checkLimitations: AnalyzerFn = (ctx) => {
  const { facts } = ctx;
  const path = facts.readmePath ?? 'README';
  const sections = facts.readmeSections.filter((s) => s.level > 0 && LIMITATIONS_HEADING_RE.test(s.heading));
  const items = (s: ReadmeSection): number => s.body.split('\n').filter((l) => /^\s*([-*+]|\d+[.)])\s+\S/.test(l)).length;
  const strong = sections.find((s) => items(s) >= 2 || countWords(s.body) >= 25);
  if (strong) return outcome.pass(`The README has an honest limitations section ("${strong.heading}").`, [sectionEvidence(path, strong)]);
  if (sections[0]) {
    return outcome.warn(
      `The "${sections[0].heading}" section is very thin. List at least two concrete limits or known issues.`,
      [sectionEvidence(path, sections[0])],
    );
  }
  const future = facts.readmeSections.find((s) => s.level > 0 && FUTURE_HEADING_RE.test(s.heading));
  if (future) {
    return outcome.warn(
      `The README has a "${future.heading}" section but no limitations section. Future work is not the same as stating what does not work today.`,
      [sectionEvidence(path, future)],
    );
  }
  return outcome.fail('No limitations section found. Judges trust projects that say what does not work yet.');
};
