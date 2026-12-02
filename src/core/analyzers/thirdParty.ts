import type { AnalyzerFn, Dependency, RepoSnapshot } from '../types';
import { notImplemented } from '../errors';

/** Headings that denote a third-party/credits section. */
export const THIRD_PARTY_HEADING_RE =
  /\b(third[- ]party|dependencies|libraries|packages|credits|acknowledg(e)?ments?|built with|tech(nology)? stack|stack|open[- ]source)\b/i;

/**
 * Parse dependency manifests present in snapshot.files (root AND monorepo manifests):
 *  - package.json: dependencies, peerDependencies, optionalDependencies (dev=false); devDependencies (dev=true).
 *  - requirements*.txt: one per line; ignore comments, blank lines, "-r"/"-e"/"--" options and URLs;
 *      name = text before any of [=<>!~;\[ @]; version = the version specifier only (e.g. ">=1.0", "~=2.31"),
 *      with extras ("[socks]") and environment markers ("; python_version>...") removed and trimmed; null if none.
 *  - pyproject.toml: [project].dependencies (PEP 621 array of strings), [project.optional-dependencies] (dev=true for
 *      groups named dev|test|lint|docs), [tool.poetry.dependencies] (skip "python"), [tool.poetry.group.*.dependencies] (dev=true).
 *      Use a minimal line-based TOML reader (no dependency): tables + string arrays + key = "value" / key = {version="..."}.
 *  - Pipfile: [packages] (dev=false), [dev-packages] (dev=true).
 * Malformed manifests are skipped (never throw). De-duplicate by ecosystem+name (keep the first, prefer dev=false).
 * PyPI names normalised per Dependency.name docs.
 * TODO(sonnet): implement.
 */
export function extractDependencies(snapshot: RepoSnapshot): Dependency[] {
  return notImplemented(`extractDependencies(${snapshot.repo.repo})`);
}

/**
 * Rule check ("third-party libraries are disclosed"). params: { includeDev?: boolean (default false), passRatio?: number (default 0.8) }.
 * A dependency counts as "mentioned" if its name (or, for scoped npm, the part after '/') appears in allDocsText()
 * case-insensitively on a word boundary (treat '-', '.', '/' and '@' as part of the name).
 * Let D = runtime deps (plus dev deps if includeDev).
 * - unknown: no manifests found (message: "No dependency manifest (package.json, requirements.txt, pyproject.toml) was found.").
 * - pass: D empty, OR mentioned/|D| >= passRatio, OR a THIRD_PARTY section exists and mentions >= 50% of D.
 * - warn: 0 < mentioned/|D| < passRatio.
 * - fail: |D| > 0 and none mentioned.
 * Evidence: up to 10 UNDISCLOSED dependency names (label "Not mentioned: <name>", path manifestPath).
 * TODO(sonnet): implement.
 */
export const checkThirdParty: AnalyzerFn = (ctx) => notImplemented(`checkThirdParty(${ctx.rule.id})`);
