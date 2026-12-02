import type { RepoFacts, RepoSnapshot, RulePack } from '../types';
import { notImplemented } from '../errors';

/**
 * Build RepoFacts ONCE per scan. Pure and synchronous; must not throw (wrap each extractor in try/catch and fall back
 * to the empty value from emptyFacts(), recording nothing else).
 *
 * Exact call order (later extractors may use earlier results):
 *   1. readmePath = findReadmePath(snapshot); readmeSections = parseReadmeSections(text); readmeWordCount = countWords(text)
 *   2. licenseInfo = extractLicense(snapshot)
 *   3. dependencies = extractDependencies(snapshot)
 *   4. packageManagers = extractPackageManagers(snapshot); framework = extractFramework(snapshot, dependencies)
 *   5. entryPoints = extractEntryPoints(snapshot)
 *   6. runCommands = extractRunCommands(snapshot, readmeSections)
 *   7. envVars = extractEnvVars(snapshot, readmePath)
 *   8. externalApiCalls = extractExternalApiCalls(snapshot)
 *   9. secretsFindings = extractSecretFindings(snapshot)
 *  10. demoLinks = extractDemoLinks(snapshot, readmeSections)
 *  11. aiSignals = extractAiSignals(snapshot, readmeText)
 *  12. eventWindow = extractEventWindow(snapshot, readmeSections, pack)
 *  13. coverage = { filesScanned: Object.keys(snapshot.files).length, textFilesInTree: tree blobs where isTextPath() }
 * TODO(sonnet): implement.
 */
export function buildFacts(snapshot: RepoSnapshot, pack: RulePack): RepoFacts {
  return notImplemented(`buildFacts(${snapshot.repo.repo}, ${pack.id})`);
}

/** Neutral empty facts (used as per-field fallbacks and in UI tests). FINAL. */
export function emptyFacts(): RepoFacts {
  return {
    entryPoints: [],
    framework: { primary: null, buildTool: null, all: [] },
    packageManagers: [],
    dependencies: [],
    envVars: [],
    externalApiCalls: [],
    secretsFindings: [],
    readmePath: null,
    readmeSections: [],
    readmeWordCount: 0,
    licenseInfo: { path: null, spdxId: null, name: null, osiApproved: null, source: 'none' },
    demoLinks: [],
    aiSignals: [],
    runCommands: [],
    eventWindow: { statementFound: false, statementEvidence: [], firstCommitAt: null, lastCommitAt: null, commitsInWindow: null, commitsBeforeWindow: null },
    coverage: { filesScanned: 0, textFilesInTree: 0 },
  };
}
