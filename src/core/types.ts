/**
 * Judge-Ready: FINAL type contract.
 *
 * Every module in src/core and src/ui depends on these types. Do NOT change a
 * shape here without updating docs/ARCHITECTURE.md. Implementers (Sonnet) fill
 * function bodies; they must not need to invent new data shapes. If a genuinely
 * missing field is discovered, add it as OPTIONAL and note it in ARCHITECTURE.md.
 *
 * Conventions
 * - All paths are repo-relative POSIX paths without a leading slash ("src/main.tsx").
 * - All timestamps are ISO-8601 strings in UTC ("2026-12-03T10:00:00Z").
 * - Line numbers are 1-based.
 * - Nothing in these types may ever hold a full secret value or a GitHub token.
 */

/* ------------------------------------------------------------------ */
/* Repository reference & snapshot (output of the GitHub layer)        */
/* ------------------------------------------------------------------ */

/** A parsed, normalised pointer to a public GitHub repository. */
export interface RepoRef {
  /** GitHub owner (user or org), original casing preserved. */
  owner: string;
  /** Repository name without ".git". */
  repo: string;
  /** Branch, tag or commit SHA if the URL named one (".../tree/<ref>"); otherwise undefined = default branch. */
  ref?: string;
  /** Sub-directory if the URL pointed inside the repo (".../tree/<ref>/<subPath>"). Informational only in MVP. */
  subPath?: string;
}

/** Where a snapshot came from. */
export type SnapshotSource = 'github' | 'cache' | 'fixture';

/** One entry from the git trees API (recursive). Only blobs and trees are kept (submodules dropped). */
export interface TreeEntry {
  path: string;
  type: 'blob' | 'tree';
  /** Byte size for blobs (from the trees API); undefined for trees. */
  size?: number;
}

/** A single "Key: value" trailer parsed from the end of a commit message. */
export interface CommitTrailer {
  /** Trailer key as written, e.g. "Co-Authored-By" (case preserved). */
  key: string;
  /** Trailer value as written, e.g. "Claude <noreply@anthropic.com>". */
  value: string;
}

/** A commit from GET /repos/{owner}/{repo}/commits (one request, per_page=100). */
export interface CommitInfo {
  sha: string;
  /** Full commit message (subject + body). */
  message: string;
  authorName: string;
  authorEmail: string;
  /** GitHub login of the author if GitHub linked it, else null. */
  authorLogin: string | null;
  /** From commits[i].author.type; "Unknown" when GitHub returned no linked user. */
  authorType: 'User' | 'Bot' | 'Unknown';
  /** commit.author.date (ISO). */
  authoredAt: string;
  /** commit.committer.date (ISO). */
  committedAt: string;
  /** Parsed trailers (see parseTrailers in github/commitParse.ts). */
  trailers: CommitTrailer[];
}

/** Why a file selected for fetching was not stored in RepoSnapshot.files. */
export type SkipReason = 'too-large' | 'binary' | 'over-limit' | 'fetch-failed' | 'budget-exceeded';

export interface SkippedFile {
  path: string;
  reason: SkipReason;
}

/**
 * Immutable raw material for every analyzer. Produced by fetchSnapshot() (network)
 * or by the fixture loader (offline). Must be JSON-serialisable (it is cached as JSON in
 * tab memory and shipped as fixtures).
 */
export interface RepoSnapshot {
  /** Bump when the shape changes; cache entries with another version are ignored. */
  schemaVersion: 1;
  /** Resolved reference (owner/repo with canonical casing from the API). */
  repo: RepoRef;
  /** Repository default branch from repo metadata (e.g. "main"). */
  defaultBranch: string;
  /** Commit SHA that tree and files were read at. */
  sha: string;
  /** Repo metadata: description (may be null). */
  description: string | null;
  /** Repo metadata: homepage URL (often the live demo); null if empty. */
  homepage: string | null;
  /** Repo metadata: license.spdx_id as GitHub detected it ("MIT", "NOASSERTION", ...); null if none. */
  githubLicenseSpdx: string | null;
  /** Repo metadata topics (may be empty). */
  topics: string[];
  /** Full recursive tree (possibly truncated, see truncated.tree). Capped at config.MAX_TREE_ENTRIES. */
  tree: TreeEntry[];
  /** Fetched text files: path -> UTF-8 text. At most config.MAX_FILES entries. */
  files: Record<string, string>;
  /** Files selected but not stored, with the reason. */
  skippedFiles: SkippedFile[];
  /** Up to 100 most recent commits on the scanned ref, newest first. */
  commits: CommitInfo[];
  /**
   * Language guess from tree file extensions (NO extra API call):
   * language display name -> number of files, e.g. { TypeScript: 42, CSS: 3 }.
   */
  languages: Record<string, number>;
  /** When the snapshot was produced (ISO). */
  fetchedAt: string;
  source: SnapshotSource;
  truncated: {
    /** GitHub reported truncated=true, or we cut the tree at MAX_TREE_ENTRIES. */
    tree: boolean;
    /** More candidate key files existed than MAX_FILES / byte budget allowed. */
    files: boolean;
    /** Exactly 100 commits were returned (there may be more history). */
    commits: boolean;
  };
  /** Number of api.github.com requests used to build this snapshot (raw file fetches are not counted). */
  apiRequestsUsed: number;
}

/* ------------------------------------------------------------------ */
/* Facts (deterministic extraction from a snapshot)                    */
/* ------------------------------------------------------------------ */

export type Confidence = 'high' | 'medium' | 'low';

/** Pointer to evidence inside the repo. `snippet` must already be secret-masked and <= 160 chars. */
export interface FileRef {
  path: string;
  line?: number;
  snippet?: string;
}

export type EntryPointKind =
  | 'html'            // index.html at root or in public/
  | 'js-main'         // src/main.tsx, src/index.js, ...
  | 'package-main'    // package.json "main" / "module"
  | 'package-script'  // package.json "start" / "dev" script target
  | 'python-main'     // main.py, app.py, manage.py, __main__.py, `if __name__ == "__main__"`
  | 'server'          // server.js, server.ts, index.js with listen(...)
  | 'dockerfile'      // Dockerfile CMD/ENTRYPOINT
  | 'notebook'        // *.ipynb at root
  | 'other';

export interface EntryPointFact {
  path: string;
  kind: EntryPointKind;
  confidence: Confidence;
  /** Short human reason, e.g. 'Referenced by <script src> in index.html'. */
  reason: string;
}

export type FrameworkCategory = 'frontend' | 'backend' | 'fullstack' | 'build-tool' | 'ml' | 'mobile' | 'cli' | 'other';

export interface FrameworkFact {
  /** Display name, e.g. "React", "Vite", "Next.js", "Flask", "FastAPI", "Streamlit". */
  name: string;
  category: FrameworkCategory;
  evidence: FileRef[];
}

export interface FrameworkInfo {
  /** The most "defining" non-build-tool framework, or null if none detected. */
  primary: FrameworkFact | null;
  /** Build tool if detected (Vite, Webpack, Next.js counts as framework not build tool, Poetry is a package manager). */
  buildTool: FrameworkFact | null;
  /** All detected frameworks/tools, primary first. */
  all: FrameworkFact[];
}

export type PackageManager = 'npm' | 'yarn' | 'pnpm' | 'bun' | 'pip' | 'poetry' | 'uv' | 'pipenv' | 'conda';

export type Ecosystem = 'npm' | 'pypi';

export interface Dependency {
  ecosystem: Ecosystem;
  /** Normalised name: npm as-is (scoped names keep scope); PyPI lowercased with [-_.]+ -> "-". */
  name: string;
  /** Version spec as written ("^18.3.1", ">=2.0", "==1.2.3") or null if absent. */
  version: string | null;
  /** True for devDependencies / dev groups (poetry dev, optional-dependencies "dev"/"test"). */
  dev: boolean;
  /** Manifest the dependency came from. */
  manifestPath: string;
}

export interface EnvVarFact {
  /** Variable name, e.g. "VITE_WEATHER_API_KEY". */
  name: string;
  /** Where the code reads it. */
  refs: FileRef[];
  /** Files that document it: .env.example / .env.sample / .env.template / README. */
  documentedIn: string[];
  /** Name matches /(KEY|SECRET|TOKEN|PASSWORD|PASS|PRIVATE|CREDENTIAL|AUTH)/i. */
  looksSecret: boolean;
}

export type HttpClient = 'fetch' | 'axios' | 'requests' | 'httpx' | 'aiohttp' | 'urllib' | 'websocket' | 'sdk' | 'other';

export interface ExternalApiFact {
  /** Hostname if a literal URL was found ("api.openai.com"); null when URL is dynamic. */
  host: string | null;
  /** Literal URL with query string removed, or null. */
  url: string | null;
  via: HttpClient;
  /** For via='sdk': the SDK package name ("openai", "@google/generative-ai", "stripe"). */
  sdk?: string;
  refs: FileRef[];
}

export interface SecretFinding {
  /** Id from SECRET_PATTERNS (analyzers/secrets.ts), or 'committed-env-file'. */
  patternId: string;
  /** Human label, e.g. "AWS access key id". */
  label: string;
  path: string;
  /** Undefined only for 'committed-env-file' detected from the tree without content. */
  line?: number;
  /** ALWAYS masked via maskSecret(); never the full value. */
  maskedValue: string;
  severity: 'high' | 'medium';
  /** Path looks like a test/fixture/example (tests/, __fixtures__/, *.test.*, fixtures/, examples/). */
  inTestOrFixture: boolean;
}

export interface ReadmeSection {
  /** Heading text without '#' and trimmed; '' for the preamble before the first heading. */
  heading: string;
  /** 0 for preamble, 1..6 for ATX headings (Setext '===' = 1, '---' = 2). */
  level: number;
  /** GitHub-style slug of heading (lowercase, spaces -> '-', punctuation removed). */
  slug: string;
  /** Body text under the heading up to the next heading of ANY level (raw markdown). */
  body: string;
  /** 1-based line of the heading (1 for preamble). */
  startLine: number;
}

export interface LicenseInfo {
  /** License file path if present ("LICENSE", "LICENSE.md", "COPYING", ...). */
  path: string | null;
  /** Best SPDX id: GitHub metadata first (unless NOASSERTION), then file-text heuristic, then package manifest. */
  spdxId: string | null;
  /** Display name, e.g. "MIT License". */
  name: string | null;
  /** True if spdxId is in data/osiLicenses.ts; null if spdxId is null. */
  osiApproved: boolean | null;
  source: 'github-api' | 'file-heuristic' | 'package-manifest' | 'none';
}

export type DemoLinkKind = 'video' | 'live-demo' | 'devpost' | 'slides' | 'other';

export interface DemoLink {
  url: string;
  kind: DemoLinkKind;
  /** Lowercased hostname without "www.". */
  host: string;
  /** README location, or the string 'repo-homepage' when taken from repo metadata. */
  foundIn: FileRef | 'repo-homepage';
}

export type AiToolId =
  | 'claude' | 'copilot' | 'cursor' | 'codex' | 'chatgpt' | 'gemini'
  | 'windsurf' | 'devin' | 'aider' | 'replit-agent' | 'v0' | 'bolt' | 'lovable' | 'other';

export type AiSignalKind =
  | 'co-author-trailer'  // "Co-Authored-By: Claude <...>"
  | 'bot-author'         // commit author type Bot or login ending "[bot]" for an AI app
  | 'generated-footer'   // "Generated with [Claude Code]", "🤖 Generated with ..."
  | 'config-file'        // CLAUDE.md, AGENTS.md, .cursorrules, .github/copilot-instructions.md, GEMINI.md
  | 'readme-mention';    // README names an AI tool

export interface AiSignal {
  tool: AiToolId;
  kind: AiSignalKind;
  /** Short human-readable evidence, max 120 chars (e.g. 'Co-Authored-By: Claude <noreply@anthropic.com>'). */
  evidence: string;
  commitSha?: string;
  path?: string;
}

export interface RunCommand {
  /** The command a judge would type, e.g. "npm run dev", "python app.py". */
  command: string;
  source: 'package-script' | 'readme' | 'makefile' | 'procfile' | 'dockerfile' | 'pyproject-script';
  /** package.json script name when source === 'package-script'. */
  scriptName?: string;
}

export interface EventWindowFact {
  /** README (or docs) contains an explicit statement of what was built during the event. */
  statementFound: boolean;
  statementEvidence: FileRef[];
  /** Oldest commit date among fetched commits (null if no commits). */
  firstCommitAt: string | null;
  lastCommitAt: string | null;
  /** If the pack defines event dates: commits inside / before the window; otherwise null. */
  commitsInWindow: number | null;
  commitsBeforeWindow: number | null;
}

/** Everything analyzers and the drill know about a repo. Built once by facts/buildFacts.ts. */
export interface RepoFacts {
  entryPoints: EntryPointFact[];
  framework: FrameworkInfo;
  packageManagers: PackageManager[];
  dependencies: Dependency[];
  envVars: EnvVarFact[];
  externalApiCalls: ExternalApiFact[];
  secretsFindings: SecretFinding[];
  /** Path of the root README used, or null if none. */
  readmePath: string | null;
  readmeSections: ReadmeSection[];
  /** Word count of the whole README (0 if none). */
  readmeWordCount: number;
  licenseInfo: LicenseInfo;
  demoLinks: DemoLink[];
  aiSignals: AiSignal[];
  runCommands: RunCommand[];
  eventWindow: EventWindowFact;
  /** Count of text files fetched vs. candidate text files in tree (for "scanned N of M" honesty). */
  coverage: { filesScanned: number; textFilesInTree: number };
}

/* ------------------------------------------------------------------ */
/* Rules, analyzers, findings                                          */
/* ------------------------------------------------------------------ */

export type Severity = 'blocker' | 'warning' | 'info';
export type FindingStatus = 'pass' | 'fail' | 'warn' | 'unknown';

/** Ids of analyzers registered in analyzers/registry.ts. Rule packs may only use these. */
export type AnalyzerId =
  | 'license' | 'readme' | 'setup' | 'aiDisclosure' | 'thirdParty' | 'limitations'
  | 'secrets' | 'demoLink' | 'eventWindow' | 'aiSignals' | 'entryPoint' | 'envVars'
  | 'externalApi' | 'framework' | 'publicRepo';

/** Which "2-minute judge view" question a rule feeds (optional). */
export type JudgeQuestionId = 'find-demo' | 'run-it' | 'understand-problem' | 'see-disclosures';

export interface Rule {
  /** Stable kebab-case id, unique within a pack ("ai-disclosure"). */
  id: string;
  title: string;
  severity: Severity;
  /** What the rule checks, one or two sentences. */
  description: string;
  /** Why a judge or organiser cares. */
  whyItMatters: string;
  /** Where the rule comes from (official rules page, common practice, ...). */
  sourceNote: string;
  analyzerId: AnalyzerId;
  /** One actionable sentence telling the participant how to fix a fail/warn. */
  fixHint: string;
  /** Optional analyzer-specific parameters (documented per analyzer). */
  params?: Record<string, unknown>;
  /** Feeds this judge-view question. */
  judgeView?: JudgeQuestionId;
}

export interface JudgingCriterion {
  id: string;
  name: string;
  /** Relative weight; equal weights should all be 1. */
  weight: number;
  description?: string;
}

export interface RulePack {
  /** File-name id ("launchpad-hacks"). */
  id: string;
  name: string;
  /** Semver of the pack content. */
  version: string;
  description: string;
  event: {
    name: string;
    url: string | null;
    host: string | null;
    /** ISO start of the hacking window, null when unknown. */
    startsAt: string | null;
    endsAt: string | null;
    studentOnly: boolean | null;
  };
  judgingCriteria: JudgingCriterion[];
  /** Date the rules were last checked against the official page (YYYY-MM-DD) or null. */
  verifiedAt: string | null;
  /** Optional plain-language notes shown with the results (deadline, unknown dates, unverified links). */
  notes?: string[];
  rules: Rule[];
}

export interface Evidence {
  /** Short label shown in the UI ("README.md line 12", "commit a1b2c3d"). */
  label: string;
  path?: string;
  line?: number;
  /** Absolute URL to view the evidence on github.com at the scanned sha (built by the engine). */
  url?: string;
  /** Masked, <= 160 chars. */
  snippet?: string;
}

/** What an analyzer returns for one rule. The engine wraps it into a Finding. */
export interface AnalyzerOutcome {
  status: FindingStatus;
  /** One or two plain sentences for the participant. */
  message: string;
  evidence: Evidence[];
}

export interface AnalyzerContext {
  snapshot: RepoSnapshot;
  facts: RepoFacts;
  pack: RulePack;
  rule: Rule;
}

/** Pure, synchronous, never throws for valid input (engine still guards with try/catch). */
export type AnalyzerFn = (ctx: AnalyzerContext) => AnalyzerOutcome;

export interface Finding {
  ruleId: string;
  /** Copied from the rule for convenient rendering. */
  title: string;
  severity: Severity;
  status: FindingStatus;
  message: string;
  evidence: Evidence[];
  /** Copied from the rule: what the check looks at, in plain words. */
  description: string;
  /** Where the check looked (files, headings, metadata), so a FAIL or UNKNOWN still names the places that were searched. */
  lookedIn: string[];
  /** Copied from the rule; shown when status is fail/warn/unknown. */
  fixHint: string;
  whyItMatters: string;
  sourceNote: string;
}

/* ------------------------------------------------------------------ */
/* Scorecard & judge view                                              */
/* ------------------------------------------------------------------ */

export type Verdict = 'ready' | 'almost' | 'not-ready';
export type JudgeAnswer = 'yes' | 'partly' | 'no';

export interface JudgeViewItem {
  id: JudgeQuestionId;
  /** e.g. "Can a judge find the demo in under 2 minutes?" */
  question: string;
  answer: JudgeAnswer;
  /** One sentence explaining the answer with concrete pointers. */
  detail: string;
  relatedRuleIds: string[];
}

export interface ScoreCard {
  /** 0..100 integer; see scorecard/scorecard.ts for the exact formula. */
  readinessScore: number;
  verdict: Verdict;
  counts: Record<FindingStatus, number>;
  /** Number of blocker rules with status 'fail'. */
  blockerFails: number;
  /** Always exactly 4 items in JudgeQuestionId order: find-demo, run-it, understand-problem, see-disclosures. */
  judgeView: JudgeViewItem[];
  /** Up to 3 highest-impact fail/warn findings, ranked: blocker fail > warning fail > blocker warn > warning warn > info fail > info warn; ties keep pack order. */
  topFixes: Finding[];
  /** Honest caveats to show next to the score (rate-limit truncation, partial scan, fixture data, ...). */
  caveats: string[];
}

/* ------------------------------------------------------------------ */
/* Drill                                                               */
/* ------------------------------------------------------------------ */

export type QuestionCategory =
  | 'entry-point' | 'framework' | 'build-tool' | 'dependency-purpose' | 'env-vars'
  | 'external-api' | 'secrets-source' | 'run-command' | 'license' | 'package-manager';

export type Difficulty = 'easy' | 'medium' | 'hard';

export interface Question {
  /** Deterministic id: `${category}:${stableKey}` (e.g. "env-vars:VITE_WEATHER_API_KEY"). */
  id: string;
  category: QuestionCategory;
  difficulty: Difficulty;
  prompt: string;
  /** Exactly 4 distinct, non-empty options. */
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  /** Why the correct answer is correct, citing the file. */
  explanation: string;
  evidence: FileRef[];
}

export interface DrillAnswer {
  questionId: string;
  chosenIndex: 0 | 1 | 2 | 3;
  correct: boolean;
}

export interface WeakArea {
  category: QuestionCategory;
  /** Human label ("Environment variables"). */
  label: string;
  missed: number;
  total: number;
  /** What to review before judging, e.g. "Open .env.example and src/api.ts". */
  tip: string;
  evidence: FileRef[];
}

export interface DrillResult {
  total: number;
  correctCount: number;
  /** Comprehension score 0..100 integer = round(100 * correct / total); 0 when total is 0. */
  score: number;
  byCategory: Partial<Record<QuestionCategory, { correct: number; total: number }>>;
  /** Categories with at least one miss, sorted by missed desc then category order. */
  weakAreas: WeakArea[];
  /** True when fewer than DRILL_MIN_QUESTIONS could be generated (tiny repo). UI must say so. */
  insufficientData: boolean;
}

/* ------------------------------------------------------------------ */
/* Disclosure draft                                                    */
/* ------------------------------------------------------------------ */

export type DisclosureSectionId = 'ai-tools' | 'third-party' | 'limitations' | 'event-window';

export interface DisclosureSection {
  id: DisclosureSectionId;
  title: string;
  /** Markdown body for this section (without the heading). */
  body: string;
  /** False when the body contains at least one placeholder. */
  complete: boolean;
}

export interface DisclosurePlaceholder {
  sectionId: DisclosureSectionId;
  /** Exact placeholder text as it appears in markdown, e.g. "[[FILL IN: dates you worked during the event]]". */
  token: string;
  hint: string;
}

export interface DisclosureDraft {
  /** Full copy-paste markdown: "## Disclosures" + 4 sections in DisclosureSectionId order. */
  markdown: string;
  sections: DisclosureSection[];
  placeholders: DisclosurePlaceholder[];
}

/* ------------------------------------------------------------------ */
/* Pipeline (UI <-> core boundary)                                     */
/* ------------------------------------------------------------------ */

export type FixtureId = 'sample-weak' | 'sample-strong';

export type CheckInput =
  | { kind: 'url'; url: string; packId: string; /** In-memory only. Never persisted or logged. */ token?: string }
  | { kind: 'fixture'; fixtureId: FixtureId; packId: string };

export type ScanStage =
  | 'resolving'          // parse URL, check cache
  | 'fetching-metadata'  // GET /repos/{o}/{r}
  | 'fetching-commits'   // GET /repos/{o}/{r}/commits?per_page=100
  | 'fetching-tree'      // GET /repos/{o}/{r}/git/trees/{sha}?recursive=1
  | 'fetching-files'     // raw.githubusercontent.com
  | 'analyzing'
  | 'done';

export interface ScanProgress {
  stage: ScanStage;
  /** Only during 'fetching-files'. */
  filesFetched?: number;
  filesTotal?: number;
  /** True when served from the in-memory (tab-only) cache. */
  fromCache?: boolean;
}

export interface CheckReport {
  input: CheckInput;
  snapshot: RepoSnapshot;
  facts: RepoFacts;
  pack: RulePack;
  findings: Finding[];
  scorecard: ScoreCard;
  disclosure: DisclosureDraft;
  /** GitHub rate-limit state after the scan, when known. */
  rateLimit: RateLimitInfo | null;
}

export interface RateLimitInfo {
  limit: number;
  remaining: number;
  /** ISO time the window resets. */
  resetAt: string;
}
