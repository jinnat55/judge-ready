import type { RepoSnapshot, Rule, RulePack, AnalyzerContext, RepoFacts } from '../types';
import { emptyFacts } from '../facts/buildFacts';

/** Test helper (FINAL): a minimal valid snapshot whose tree contains every file in `files`. */
export function makeSnapshot(files: Record<string, string>, overrides: Partial<RepoSnapshot> = {}): RepoSnapshot {
  const tree = Object.entries(files).map(([path, text]) => ({ path, type: 'blob' as const, size: text.length }));
  return {
    schemaVersion: 1,
    repo: { owner: 'test-owner', repo: 'test-repo' },
    defaultBranch: 'main',
    sha: 'f'.repeat(40),
    description: null,
    homepage: null,
    githubLicenseSpdx: null,
    topics: [],
    tree,
    files,
    skippedFiles: [],
    commits: [],
    languages: {},
    fetchedAt: '2026-12-03T00:00:00Z',
    source: 'github',
    truncated: { tree: false, files: false, commits: false },
    apiRequestsUsed: 3,
    ...overrides,
  };
}

/** Test helper (FINAL): a pack with no dates. */
export function makePack(rules: Rule[] = [], event: Partial<RulePack['event']> = {}): RulePack {
  return {
    id: 'test-pack', name: 'Test pack', version: '0.0.0', description: 'test',
    event: { name: 'Test Hack', url: null, host: null, startsAt: null, endsAt: null, studentOnly: null, ...event },
    judgingCriteria: [], verifiedAt: null, rules,
  };
}

/** Test helper (FINAL): a rule for the given analyzer. */
export function makeRule(analyzerId: Rule['analyzerId'], params?: Record<string, unknown>): Rule {
  return {
    id: `test-${analyzerId.toLowerCase()}`, title: analyzerId, severity: 'blocker', description: 'd', whyItMatters: 'w',
    sourceNote: 's', analyzerId, fixHint: 'f', params,
  };
}

/** Test helper (FINAL): an AnalyzerContext with explicit facts (so check tests don't depend on extractors). */
export function makeCtx(snapshot: RepoSnapshot, facts: Partial<RepoFacts>, rule: Rule, pack: RulePack = makePack([rule])): AnalyzerContext {
  return { snapshot, facts: { ...emptyFacts(), ...facts }, pack, rule };
}
