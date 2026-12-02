import type { CommitInfo, CommitTrailer } from '../types';

/**
 * Parse git trailers from a commit message.
 *
 * Contract:
 * - Trailers are the LAST paragraph of the message (after the last blank line), only if EVERY non-empty
 *   line in that paragraph matches /^([A-Za-z][A-Za-z0-9-]*):\s+(.+)$/ . Otherwise return [].
 * - A message with no blank line (subject only) has no trailers.
 * - Keys keep their original casing; values are trimmed. Order preserved. Duplicates kept.
 * - Lines like "🤖 Generated with [Claude Code](...)" are NOT trailers (no "Key:" form); aiSignals handles them.
 */
export function parseTrailers(message: string): CommitTrailer[] {
  const normalised = message.replace(/\r\n?/g, '\n').replace(/\s+$/, '');
  const paragraphs = normalised.split(/\n[ \t]*\n/);
  if (paragraphs.length < 2) return [];
  const last = paragraphs[paragraphs.length - 1] ?? '';
  const lines = last.split('\n').filter((l) => l.trim() !== '');
  if (lines.length === 0) return [];
  const out: CommitTrailer[] = [];
  for (const line of lines) {
    const m = /^([A-Za-z][A-Za-z0-9-]*):\s+(.+)$/.exec(line);
    if (!m) return [];
    out.push({ key: m[1] as string, value: (m[2] as string).trim() });
  }
  return out;
}

/** Minimal shape of one item from GET /repos/{o}/{r}/commits that we read. */
export interface GitHubCommitJson {
  sha: string;
  commit: {
    message: string;
    author: { name?: string; email?: string; date?: string } | null;
    committer: { name?: string; email?: string; date?: string } | null;
  };
  author: { login: string; type: string } | null;
}

/**
 * Map one GitHub commits API item to CommitInfo.
 * - authorType: 'Bot' if author.type === 'Bot' OR login ends with '[bot]'; 'User' if author present; else 'Unknown'.
 * - missing names/emails -> ''; missing dates -> '' (never throw).
 * - trailers via parseTrailers(message).
 */
export function toCommitInfo(json: GitHubCommitJson): CommitInfo {
  const commit = json.commit ?? { message: '', author: null, committer: null };
  const message = commit.message ?? '';
  const login = json.author?.login ?? null;
  let authorType: CommitInfo['authorType'] = 'Unknown';
  if (json.author) {
    authorType = json.author.type === 'Bot' || (login?.endsWith('[bot]') ?? false) ? 'Bot' : 'User';
  }
  return {
    sha: json.sha,
    message,
    authorName: commit.author?.name ?? '',
    authorEmail: commit.author?.email ?? '',
    authorLogin: login,
    authorType,
    authoredAt: commit.author?.date ?? '',
    committedAt: commit.committer?.date ?? '',
    trailers: parseTrailers(message),
  };
}
