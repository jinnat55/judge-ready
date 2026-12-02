import type { RepoRef } from '../types';
import { JudgeReadyError } from '../errors';

/** GitHub owner: 1-39 chars, alphanumeric or single hyphens, no leading/trailing hyphen. */
const OWNER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;
/** GitHub repo name: letters, digits, '.', '-', '_' (not "." or ".."). */
const REPO_RE = /^[A-Za-z0-9._-]{1,100}$/;

/** Reserved first path segments on github.com that are never owners. */
const RESERVED = new Set([
  'settings', 'orgs', 'marketplace', 'explore', 'topics', 'trending', 'collections', 'sponsors',
  'notifications', 'login', 'logout', 'join', 'about', 'pricing', 'features', 'enterprise', 'search',
  'pulls', 'issues', 'codespaces', 'new', 'organizations', 'apps', 'site', 'contact',
]);

/**
 * Parse anything a participant might paste into a RepoRef. FULLY IMPLEMENTED (final).
 *
 * Accepts:
 * - `owner/repo`
 * - `github.com/owner/repo`, `https://github.com/owner/repo`, `http://www.github.com/owner/repo/`
 * - `.git` suffix, query strings and #fragments (ignored)
 * - `https://github.com/owner/repo/tree/<ref>[/<subPath>]` and `/blob/<ref>/<path>` (path's directory becomes subPath)
 * - `git@github.com:owner/repo.git`
 * - other sub-pages (`/issues`, `/pulls`, `/actions`, ...) -> just owner/repo
 *
 * Note: refs containing '/' (e.g. "feature/x") are ambiguous in URLs; the first segment is taken as ref.
 *
 * @throws JudgeReadyError('invalid-url') for anything else (gists, other hosts, missing repo, bad names).
 */
export function parseRepoUrl(input: string): RepoRef {
  const raw = (input ?? '').trim();
  if (!raw) throw invalid('Paste a GitHub repository URL, for example https://github.com/owner/repo.');

  let path: string;
  const ssh = /^git@github\.com:(.+)$/i.exec(raw);
  if (ssh) {
    path = ssh[1]!;
  } else if (/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+\/?$/.test(raw) && !/^(www\.)?github\.com\//i.test(raw)) {
    path = raw;
  } else {
    const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
    let url: URL;
    try {
      url = new URL(withScheme);
    } catch {
      throw invalid('That does not look like a URL. Use https://github.com/owner/repo.');
    }
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    if (host !== 'github.com') {
      throw invalid('Only github.com repositories are supported.');
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') throw invalid('Use an https://github.com URL.');
    path = url.pathname;
  }

  const segments = path
    .split(/[?#]/)[0]!
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length < 2) throw invalid('The URL needs both an owner and a repository name: github.com/owner/repo.');

  const owner = decodeURIComponent(segments[0]!);
  const repo = decodeURIComponent(segments[1]!).replace(/\.git$/i, '');

  if (RESERVED.has(owner.toLowerCase())) throw invalid('That is a GitHub page, not a repository URL.');
  if (!OWNER_RE.test(owner)) throw invalid(`"${owner}" is not a valid GitHub owner name.`);
  if (!REPO_RE.test(repo) || repo === '.' || repo === '..') throw invalid(`"${repo}" is not a valid repository name.`);

  const result: RepoRef = { owner, repo };
  const kind = segments[2];
  if ((kind === 'tree' || kind === 'blob') && segments[3]) {
    result.ref = decodeURIComponent(segments[3]);
    const rest = segments.slice(4).map(decodeURIComponent);
    if (kind === 'blob') rest.pop(); // drop file name, keep its directory
    if (rest.length) result.subPath = rest.join('/');
  }
  return result;
}

/** Canonical display form "owner/repo". */
export function formatRepoRef(ref: RepoRef): string {
  return `${ref.owner}/${ref.repo}`;
}

function invalid(message: string): JudgeReadyError {
  return new JudgeReadyError('invalid-url', message);
}
