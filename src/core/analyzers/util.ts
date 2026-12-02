import type { AnalyzerOutcome, Evidence, FileRef, ReadmeSection, RepoFacts, RepoSnapshot } from '../types';

/** Shared helpers for analyzers. FULLY IMPLEMENTED (final). */

/** 1-based line number of a character index in text. */
export function lineAt(text: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i++) if (text.charCodeAt(i) === 10) line++;
  return line;
}

/** Collapse whitespace and cut to max chars with an ellipsis. Caller must mask secrets BEFORE calling. */
export function snippet(s: string, max = 160): string {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

/** First section whose heading matches. */
export function findSection(sections: readonly ReadmeSection[], re: RegExp): ReadmeSection | undefined {
  return sections.find((s) => s.level > 0 && re.test(s.heading));
}

/** All sections whose heading matches. */
export function sectionsMatching(sections: readonly ReadmeSection[], re: RegExp): ReadmeSection[] {
  return sections.filter((s) => s.level > 0 && re.test(s.heading));
}

/** README text ('' if none). */
export function readmeText(snapshot: RepoSnapshot, facts: RepoFacts): string {
  return facts.readmePath ? snapshot.files[facts.readmePath] ?? '' : '';
}

/**
 * Text of README + any fetched prose docs at root or under docs/ (used for "disclosed anywhere" checks).
 * Includes *.md, *.mdx, *.rst, and *.txt EXCEPT manifests (requirements*.txt) and license files, so a dependency
 * listed only in requirements.txt never counts as "disclosed".
 */
export function allDocsText(snapshot: RepoSnapshot): string {
  return Object.entries(snapshot.files)
    .filter(([p]) => {
      const base = p.split('/').pop() ?? p;
      if (!/\.(md|mdx|rst|txt)$/i.test(base)) return false;
      if (/^requirements.*\.txt$/i.test(base) || /^(LICEN[CS]E|COPYING)/i.test(base)) return false;
      return /^docs\//i.test(p) || !p.includes('/');
    })
    .map(([, t]) => t)
    .join('\n\n');
}

export function refToEvidence(ref: FileRef): Evidence {
  const label = ref.line ? `${ref.path} line ${ref.line}` : ref.path;
  return { label, path: ref.path, line: ref.line, snippet: ref.snippet };
}

export function sectionEvidence(readmePath: string, s: ReadmeSection): Evidence {
  return { label: `${readmePath}: "${s.heading || '(intro)'}"`, path: readmePath, line: s.startLine, snippet: snippet(s.body, 160) };
}

/** Convenience constructors. */
export const outcome = {
  pass: (message: string, evidence: Evidence[] = []): AnalyzerOutcome => ({ status: 'pass', message, evidence }),
  warn: (message: string, evidence: Evidence[] = []): AnalyzerOutcome => ({ status: 'warn', message, evidence }),
  fail: (message: string, evidence: Evidence[] = []): AnalyzerOutcome => ({ status: 'fail', message, evidence }),
  unknown: (message: string, evidence: Evidence[] = []): AnalyzerOutcome => ({ status: 'unknown', message, evidence }),
};

/** Read a typed param from rule.params with a default. */
export function param<T>(params: Record<string, unknown> | undefined, key: string, fallback: T): T {
  const v = params?.[key];
  return v === undefined ? fallback : (v as T);
}

/** [path, text] for README + prose docs at root or under docs/ (same filter as allDocsText), path-sorted. */
export function docFiles(snapshot: RepoSnapshot): Array<[string, string]> {
  return Object.entries(snapshot.files)
    .filter(([p]) => {
      const base = p.split('/').pop() ?? p;
      if (!/\.(md|mdx|rst|txt)$/i.test(base)) return false;
      if (/^requirements.*\.txt$/i.test(base) || /^(LICEN[CS]E|COPYING)/i.test(base)) return false;
      return /^docs\//i.test(p) || !p.includes('/');
    })
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

/** github.com commit URL, or undefined for fixture snapshots (fixtures never carry links). */
export function commitUrl(snapshot: RepoSnapshot, sha: string | undefined): string | undefined {
  if (!sha || snapshot.source === 'fixture') return undefined;
  return `https://github.com/${snapshot.repo.owner}/${snapshot.repo.repo}/commit/${sha}`;
}
