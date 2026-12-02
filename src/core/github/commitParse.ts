import type { CommitInfo, CommitTrailer } from '../types';
import { notImplemented } from '../errors';

/**
 * Parse git trailers from a commit message.
 *
 * Contract:
 * - Trailers are the LAST paragraph of the message (after the last blank line), only if EVERY non-empty
 *   line in that paragraph matches /^([A-Za-z][A-Za-z0-9-]*):\s+(.+)$/ . Otherwise return [].
 * - A message with no blank line (subject only) has no trailers.
 * - Keys keep their original casing; values are trimmed. Order preserved. Duplicates kept.
 * - Lines like "🤖 Generated with [Claude Code](...)" are NOT trailers (no "Key:" form); aiSignals handles them.
 *
 * TODO(sonnet): implement.
 */
export function parseTrailers(message: string): CommitTrailer[] {
  return notImplemented(`parseTrailers(${message.length} chars)`);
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
 *
 * TODO(sonnet): implement.
 */
export function toCommitInfo(json: GitHubCommitJson): CommitInfo {
  return notImplemented(`toCommitInfo(${json.sha})`);
}
