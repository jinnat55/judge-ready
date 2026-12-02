import type { RepoFacts, RepoSnapshot, RulePack } from '../types';
import { extractAiSignals } from '../analyzers/aiSignals';
import { extractDemoLinks } from '../analyzers/demoLink';
import { extractEntryPoints } from '../analyzers/entryPoint';
import { extractEnvVars } from '../analyzers/envVars';
import { extractEventWindow } from '../analyzers/eventWindow';
import { extractExternalApiCalls } from '../analyzers/externalApi';
import { extractFramework, extractPackageManagers } from '../analyzers/framework';
import { extractLicense } from '../analyzers/license';
import { countWords, findReadmePath, parseReadmeSections } from '../analyzers/readme';
import { extractSecretFindings } from '../analyzers/secrets';
import { extractRunCommands } from '../analyzers/setup';
import { extractDependencies } from '../analyzers/thirdParty';
import { isTextPath } from '../github/selectKeyFiles';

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
 */
export function buildFacts(snapshot: RepoSnapshot, pack: RulePack): RepoFacts {
  const facts = emptyFacts();
  /** Run one extractor; on any failure keep the empty value already in `facts`. */
  const step = (fn: () => void): void => {
    try {
      fn();
    } catch {
      /* one failing extractor must not break the scan */
    }
  };
  let readmeText = '';
  step(() => {
    const path = findReadmePath(snapshot);
    const text = path ? snapshot.files[path] ?? '' : '';
    const sections = parseReadmeSections(text, { plain: path !== null && /\.rst$/i.test(path) });
    const words = countWords(text);
    facts.readmePath = path;
    facts.readmeSections = sections;
    facts.readmeWordCount = words;
    readmeText = text;
  });
  step(() => { facts.licenseInfo = extractLicense(snapshot); });
  step(() => { facts.dependencies = extractDependencies(snapshot); });
  step(() => { facts.packageManagers = extractPackageManagers(snapshot); });
  step(() => { facts.framework = extractFramework(snapshot, facts.dependencies); });
  step(() => { facts.entryPoints = extractEntryPoints(snapshot); });
  step(() => { facts.runCommands = extractRunCommands(snapshot, facts.readmeSections); });
  step(() => { facts.envVars = extractEnvVars(snapshot, facts.readmePath); });
  step(() => { facts.externalApiCalls = extractExternalApiCalls(snapshot); });
  step(() => { facts.secretsFindings = extractSecretFindings(snapshot); });
  step(() => { facts.demoLinks = extractDemoLinks(snapshot, facts.readmeSections); });
  step(() => { facts.aiSignals = extractAiSignals(snapshot, readmeText); });
  step(() => { facts.eventWindow = extractEventWindow(snapshot, facts.readmeSections, pack); });
  step(() => {
    facts.coverage = {
      filesScanned: Object.keys(snapshot.files).length,
      textFilesInTree: snapshot.tree.filter((e) => e.type === 'blob' && isTextPath(e.path)).length,
    };
  });
  return facts;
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
