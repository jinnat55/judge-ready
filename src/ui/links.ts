import type { FileRef, RepoSnapshot } from '../core/types';
import { GITHUB_WEB } from '../core/config';

/** github.com URL for a file (and line) at the scanned sha; undefined for bundled sample data (no live repo). */
export function fileUrl(snapshot: RepoSnapshot, ref: FileRef): string | undefined {
  if (snapshot.source === 'fixture') return undefined;
  const path = ref.path.split('/').map(encodeURIComponent).join('/');
  return `${GITHUB_WEB}/${snapshot.repo.owner}/${snapshot.repo.repo}/blob/${snapshot.sha}/${path}${ref.line ? `#L${ref.line}` : ''}`;
}

/** Only ever open http(s) links, whatever a snapshot or a README contained. */
export function isSafeHttpUrl(url: string | undefined): url is string {
  return typeof url === 'string' && /^https?:\/\//i.test(url);
}
