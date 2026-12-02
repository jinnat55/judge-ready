import type { AnalyzerFn, Evidence, ReadmeSection, RepoSnapshot } from '../types';
import { outcome, param, sectionEvidence } from './util';

/** Root README candidates in priority order (case-insensitive). */
export const README_NAMES = ['README.md', 'README.mdx', 'README.rst', 'README.txt', 'README'] as const;

/** Headings that tell a judge WHAT the project is / which problem it solves. */
export const PROBLEM_HEADING_RE = /\b(about|overview|problem|why|inspiration|what it does|introduction|motivation|the idea|summary)\b/i;

/** Path of the root README in snapshot.files (first README_NAMES match, case-insensitive), or null. */
export function findReadmePath(snapshot: RepoSnapshot): string | null {
  const paths = Object.keys(snapshot.files).filter((p) => !p.includes('/'));
  for (const name of README_NAMES) {
    const hit = paths.filter((p) => p.toLowerCase() === name.toLowerCase()).sort()[0];
    if (hit !== undefined) return hit;
  }
  return null;
}

/**
 * Split markdown into sections.
 * - Recognise ATX headings (^#{1,6}\s+text, optional closing #'s) and Setext headings (line followed by ===/---).
 * - Ignore heading-like lines inside fenced code blocks (``` or ~~~).
 * - Strip inline markdown from heading text: links [t](u) -> t, emphasis/code markers, trailing emoji are kept.
 * - Emit a preamble section (level 0, heading '') ONLY if it has non-whitespace content.
 * - slug: GitHub style (lowercase, remove chars other than letters/digits/space/-/_, spaces -> '-').
 * - body excludes the heading line itself and is NOT trimmed of inner blank lines (trim ends only).
 * For .rst files, treat as plain text with a single preamble section (MVP).
 */
export function parseReadmeSections(markdown: string, opts: { plain?: boolean } = {}): ReadmeSection[] {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const sections: ReadmeSection[] = [];
  let current: { heading: string; level: number; startLine: number; body: string[] } = {
    heading: '',
    level: 0,
    startLine: 1,
    body: [],
  };
  const flush = (): void => {
    const body = current.body.join('\n').trim();
    if (current.level === 0 && body === '') return;
    sections.push({
      heading: current.heading,
      level: current.level,
      slug: current.level === 0 ? '' : slugify(current.heading),
      body,
      startLine: current.startLine,
    });
  };
  if (opts.plain) {
    current.body = lines;
    flush();
    return sections;
  }
  let fence: string | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] as string;
    const fenceMatch = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (fenceMatch) {
      const marker = (fenceMatch[1] as string)[0] as string;
      if (fence === null) fence = marker;
      else if (fence === marker) fence = null;
      current.body.push(line);
      continue;
    }
    if (fence !== null) {
      current.body.push(line);
      continue;
    }
    const atx = /^ {0,3}(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/.exec(line);
    if (atx) {
      flush();
      current = { heading: cleanHeading(atx[2] as string), level: (atx[1] as string).length, startLine: i + 1, body: [] };
      continue;
    }
    const next = lines[i + 1];
    if (
      next !== undefined &&
      /^ {0,3}(=+|-+)[ \t]*$/.test(next) &&
      /^[A-Za-z0-9_`*[(<"'\u00C0-\uFFFF]/.test(line) &&
      !/^\s*([-*+]|\d+[.)])\s/.test(line) &&
      !/^\s*[>|]/.test(line)
    ) {
      flush();
      current = {
        heading: cleanHeading(line.trim()),
        level: (next.trim()[0] as string) === '=' ? 1 : 2,
        startLine: i + 1,
        body: [],
      };
      i++;
      continue;
    }
    current.body.push(line);
  }
  flush();
  return sections;
}

function cleanHeading(raw: string): string {
  return raw
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\[[^\]]*\]/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/[*_`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function slugify(heading: string): string {
  return heading
    .toLowerCase()
    .replace(/[^\p{L}\p{N} _-]/gu, '')
    .replace(/ /g, '-');
}

/** Word count: split on whitespace after removing fenced code blocks and markdown link URLs. */
export function countWords(markdown: string): number {
  const stripped = markdown
    .replace(/^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:\n {0,3}\1[`~]*[ \t]*(?=\n|$)|$)/gm, ' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ');
  const words = stripped.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
  return words.length;
}

/**
 * Words of the README "intro": the text before the first heading plus the text directly under the first heading
 * (the usual "# Title" + opening paragraph layout). Used to decide whether a judge can learn what the project is.
 */
export function introWords(sections: readonly ReadmeSection[]): number {
  const pre = sections.find((s) => s.level === 0);
  const first = sections.find((s) => s.level > 0);
  return (pre ? countWords(pre.body) : 0) + (first ? countWords(first.body) : 0);
}

/**
 * Rule check. params: { minWords?: number (default 80) }.
 * - fail: no README.
 * - warn: README has < minWords words, OR no section heading matches PROBLEM_HEADING_RE and the preamble < 30 words.
 * - pass otherwise. Message: "README found (N words, M sections)."
 * Evidence: README path; problem section if found.
 */
export const checkReadme: AnalyzerFn = (ctx) => {
  const { facts, rule } = ctx;
  if (!facts.readmePath) {
    return outcome.fail('No README found at the repository root. Judges open the README first.');
  }
  const minWords = param<number>(rule.params, 'minWords', 80);
  const sections = facts.readmeSections;
  const problem = sections.find((s) => s.level > 0 && PROBLEM_HEADING_RE.test(s.heading));
  const preWords = introWords(sections);
  const evidence: Evidence[] = [{ label: facts.readmePath, path: facts.readmePath, line: 1 }];
  if (problem) evidence.push(sectionEvidence(facts.readmePath, problem));
  const nSections = sections.filter((s) => s.level > 0).length;
  const summary = `README found (${facts.readmeWordCount} word${facts.readmeWordCount === 1 ? '' : 's'}, ${nSections} section${nSections === 1 ? '' : 's'}).`;
  if (facts.readmeWordCount < minWords) {
    return outcome.warn(`${summary} That is short: aim for at least ${minWords} words that say what the project is and how to run it.`, evidence);
  }
  if (!problem && preWords < 30) {
    return outcome.warn(`${summary} It has no clear "About" or "Problem" section, so a judge may not learn what problem it solves.`, evidence);
  }
  return outcome.pass(summary, evidence);
};
