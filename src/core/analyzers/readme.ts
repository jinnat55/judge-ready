import type { AnalyzerFn, ReadmeSection, RepoSnapshot } from '../types';
import { notImplemented } from '../errors';

/** Root README candidates in priority order (case-insensitive). */
export const README_NAMES = ['README.md', 'README.mdx', 'README.rst', 'README.txt', 'README'] as const;

/** Headings that tell a judge WHAT the project is / which problem it solves. */
export const PROBLEM_HEADING_RE = /\b(about|overview|problem|why|inspiration|what it does|introduction|motivation|the idea|summary)\b/i;

/** Path of the root README in snapshot.files (first README_NAMES match, case-insensitive), or null. TODO(sonnet). */
export function findReadmePath(snapshot: RepoSnapshot): string | null {
  return notImplemented(`findReadmePath(${snapshot.repo.repo})`);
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
 * TODO(sonnet): implement.
 */
export function parseReadmeSections(markdown: string): ReadmeSection[] {
  return notImplemented(`parseReadmeSections(${markdown.length})`);
}

/** Word count: split on whitespace after removing fenced code blocks and markdown link URLs. TODO(sonnet). */
export function countWords(markdown: string): number {
  return notImplemented(`countWords(${markdown.length})`);
}

/**
 * Rule check. params: { minWords?: number (default 80) }.
 * - fail: no README.
 * - warn: README has < minWords words, OR no section heading matches PROBLEM_HEADING_RE and the preamble < 30 words.
 * - pass otherwise. Message: "README found (N words, M sections)."
 * Evidence: README path; problem section if found.
 * TODO(sonnet): implement.
 */
export const checkReadme: AnalyzerFn = (ctx) => notImplemented(`checkReadme(${ctx.rule.id})`);
