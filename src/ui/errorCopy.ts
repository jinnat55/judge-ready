import type { JudgeReadyErrorCode } from '../core/errors';

/** User-facing copy per error code. FINAL wording (may be polished, meaning must stay). `action` = primary button. */
export const ERROR_COPY: Readonly<Record<JudgeReadyErrorCode, { title: string; body: string; action: 'retry' | 'use-sample' | 'edit-url' | 'add-token' }>> = {
  'invalid-url': { title: 'That is not a GitHub repository URL', body: 'Paste a link like https://github.com/owner/repo.', action: 'edit-url' },
  'not-found-or-private': { title: 'Repository not found', body: 'It may be private, renamed, or misspelled. Judge-Ready can only read public repositories. Judges will not be able to open a private repo either.', action: 'edit-url' },
  'rate-limited': { title: 'GitHub rate limit reached', body: 'GitHub allows 60 requests per hour for unauthenticated REST API use, and its secondary limits (bursts, concurrency) may differ. Try a bundled sample now, wait until the reset time, or add a token (kept in memory only).', action: 'use-sample' },
  'bad-token': { title: 'GitHub rejected the token', body: 'Check the token or remove it to continue without one.', action: 'add-token' },
  'empty-repo': { title: 'This repository is empty', body: 'Push at least one commit, then check again.', action: 'edit-url' },
  'network': { title: 'Could not reach GitHub', body: 'Check your connection. You can still explore the bundled samples offline.', action: 'use-sample' },
  'github-error': { title: 'GitHub returned an error', body: 'Please try again in a moment.', action: 'retry' },
  'unknown-pack': { title: 'Rule pack not found', body: 'Choose another rule pack.', action: 'retry' },
  'invalid-pack': { title: 'Rule pack is invalid', body: 'The selected rule pack has errors.', action: 'retry' },
  'aborted': { title: 'Scan cancelled', body: 'Nothing was saved.', action: 'retry' },
};
