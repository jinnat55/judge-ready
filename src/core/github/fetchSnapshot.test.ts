import { describe, it } from 'vitest';

// Acceptance criteria for fetchSnapshot (implement with an injected fetchImpl mock; NO real network).
describe('fetchSnapshot', () => {
  it.todo('makes exactly 3 api.github.com requests on a cold scan (repo, commits, tree) and reports apiRequestsUsed=3');
  it.todo('makes 2 api requests and returns source="cache" when the head sha is cached');
  it.todo('never sends the Authorization header to raw.githubusercontent.com');
  it.todo('maps 404 on repo metadata to not-found-or-private');
  it.todo('maps 403 + x-ratelimit-remaining: 0 to rate-limited with ISO resetAt');
  it.todo('maps 401 with token to bad-token');
  it.todo('maps 409 on commits to empty-repo');
  it.todo('marks a 404 raw file as skippedFiles fetch-failed without failing the scan');
  it.todo('sets truncated.tree when GitHub returns truncated: true');
  it.todo('stops at MAX_TOTAL_BYTES and records budget-exceeded');
  it.todo('rejects with aborted when the AbortSignal fires');
});
