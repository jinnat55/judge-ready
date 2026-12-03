# Judge-Ready architecture (implementation contract)

This document is the contract for the implementer. Types in `src/core/types.ts` are final. Every stub has a JSDoc
contract and a `TODO(sonnet)` marker; acceptance tests sit next to it as `it.skip(...)` (change to `it(...)` when
the module is implemented) or `it.todo(...)` (write the test). Do not add runtime dependencies.

## 1. Product in one paragraph

A static, 100% client-side React app. The user pastes a public GitHub repo URL and picks a rule pack. The app reads
the repo through the public GitHub API (3 API requests on a cold scan) and shows: a readiness scorecard, a
"judge's first 2 minutes" view, rule findings grouped by severity, AI-use signals, a copy-paste disclosure draft,
and a deterministic "Can you defend your project?" multiple-choice drill. No backend, no LLM, no paid API.

## 2. Module map

```
src/
  main.tsx                      React root; imports tokens.css + base.css + features.css
  core/                         Pure TypeScript. No React and no DOM, except fetch in github/ (and a legacy sessionStorage purge in cache.ts)
    types.ts                    FINAL type contract
    config.ts                   FINAL limits, URLs, disclaimer, product limitations, placeholder()
    errors.ts                   FINAL JudgeReadyError + codes; notImplemented()
    pipeline.ts                 runCheck(input) -> CheckReport. The only core entry point used by the UI
    github/
      parseRepoUrl.ts           DONE (tests pass)
      commitParse.ts            parseTrailers, toCommitInfo
      selectKeyFiles.ts         choose <= 25 files (tiered priority); isTextPath; isTestOrFixturePath
      languages.ts              guessLanguages(tree), extension table (data final)
      cache.ts                  in-memory (tab-only) cache by owner/repo@sha; clearSnapshotCache; createMemoryStore
      fetchSnapshot.ts          network: repo -> commits -> (cache) -> tree -> raw files
    data/
      osiLicenses.ts            FINAL data: OSI SPDX ids + license text fingerprints
      aiTools.ts                FINAL data: AI tool names, co-author/bot/footer/config patterns, no-AI phrases
    facts/
      buildFacts.ts             runs the extractors once in a fixed order -> RepoFacts; emptyFacts() (done)
    analyzers/                  one file per analyzer: extract*() (facts) + check*() (rule outcome)
      util.ts                   DONE shared helpers (sections, evidence, outcome builders, allDocsText)
      license readme setup aiDisclosure thirdParty limitations secrets demoLink eventWindow
      aiSignals entryPoint envVars externalApi framework publicRepo
      registry.ts               DONE analyzerId -> check function
    rules/engine.ts             validateRulePack, runRules
    qa/generateQa.ts            generateQa(facts, snapshot, pack) -> 0..12 QaItem (deterministic), qaToMarkdown
    report/markdown.ts          buildMarkdownReport, buildSummaryLine, reportFileName (pure; date passed in)
    compare/diff.ts             summarizeReport, diffRuns (pure); compare/store.ts: tab-memory last-result store
    scorecard/scorecard.ts      buildScoreCard, buildJudgeView (formula fixed in JSDoc)
    drill/
      rng.ts                    DONE seeded PRNG (FNV-1a + mulberry32), shuffle, sample
      pools.ts                  DONE generic distractor pools, category labels/tips, category order
      depPurposes.ts            DONE dependency -> purpose phrases
      generateQuestions.ts      deterministic question generation; QuestionProvider (LLM extension point, NOT in MVP)
      score.ts                  scoreDrill
    disclosure/draft.ts         buildDisclosureDraft (exact markdown layout in JSDoc)
    fixtures/                   sample-weak.json, sample-strong.json, loadFixture (done)
    testing/makeSnapshot.ts     DONE test helpers (makeSnapshot, makePack, makeRule, makeCtx)
  rules/
    packs/launchpad-hacks.json  rule pack (data)
    packs/generic-devpost.json  rule pack (data)
    validatePack.ts             validatePackText/validatePackObject: custom pack validator (JSON-path errors, 200 KB, 60 rules,
                                prototype-pollution keys dropped); ANALYZER_IDS from the registry
    customPack.ts               in-memory custom pack (id 'custom-pack'); getPack('custom-pack') resolves it
    index.ts                    BUNDLED_PACKS, PACK_OPTIONS, DEFAULT_PACK_ID, getPack (resolves bundled packs and the in-memory custom pack)
  ui/
    state.ts                    DONE finite state machine (reducer + tests)
    App.tsx                     DONE wiring (side effects: runCheck, generateQuestions, scoreDrill)
    errorCopy.ts                DONE user-facing error copy
    screens/                    Landing, Scanning, Results, Drill (final props, placeholder markup)
    components/index.tsx        ScoreCardView, JudgeView, FindingsList, AiSignalsPanel, DisclosurePanel,
                                CopyButton, ErrorBanner, LimitationsNote (final props, placeholder markup)
    components/CustomPackEditor.tsx  textarea, file picker, template download, aria-live error list
    components/ReportToolbar.tsx     Markdown download, copy summary line, print (opens <details> on beforeprint)
    components/QaPrep.tsx            "Judge Q&A prep" section; components/SincePanel.tsx "Since your last check"
    download.ts                 downloadTextFile (Blob; no network)
    features.css                styles for the four features + @media print (class names are the contract)
    tokens.css                  FINAL design tokens
    base.css                    minimal base layer (replaced during the design pass)
```

## 3. Data flow

```
 user input (URL | sample) + packId (+ optional token, memory only)
            |
            v
   ui/App.tsx  --dispatch START_CHECK (token stripped)-->  ui/state.ts (screen: scanning)
            |
            v
   core/pipeline.runCheck(input, {signal, onProgress})
            |
            |-- rules/index.getPack(packId) --> engine.validateRulePack
            |
            |-- kind=url:     parseRepoUrl --> github/fetchSnapshot
            |                     api.github.com  GET /repos/{o}/{r}                       (1)
            |                     api.github.com  GET /repos/{o}/{r}/commits?per_page=100  (2) -> head sha
            |                     memory cache    hit? -> return cached snapshot (never persisted)
            |                     api.github.com  GET /repos/{o}/{r}/git/trees/{sha}?recursive=1 (3)
            |                     selectKeyFiles(tree) -> <= 25 paths
            |                     raw.githubusercontent.com/{o}/{r}/{sha}/{path}  x <= 25 (no auth, not rate-limited by API quota)
            |                     guessLanguages, putCachedSnapshot
            |-- kind=fixture: fixtures/loadFixture
            v
        RepoSnapshot (immutable, JSON-serialisable)
            |
            v
   facts/buildFacts(snapshot, pack)  -- analyzers' extract*() in fixed order --> RepoFacts
            |
            +--> rules/engine.runRules(pack, snapshot, facts) -- registry[rule.analyzerId](ctx) --> Finding[]
            |            |
            |            v
            |     scorecard/buildScoreCard(findings, facts, snapshot, pack) --> ScoreCard (+ judge view)
            |
            +--> disclosure/buildDisclosureDraft(facts, snapshot, pack) --> DisclosureDraft
            v
        CheckReport  --dispatch CHECK_SUCCEEDED-->  Results screen
                                                     |
                                   "Can you defend your project?"
                                                     v
                         drill/generateQuestions(facts, snapshot)  (lazy, deterministic seed)
                                                     v
                         Drill screen --answers--> drill/scoreDrill --> DrillResult (score + weak areas)
```

## 4. Implementation order (do these in order; each step ends green)

1. `github/commitParse.ts` (+ unskip tests)
2. `github/selectKeyFiles.ts`, `github/languages.ts` (+ tests)
3. `analyzers/readme.ts` (findReadmePath, parseReadmeSections, countWords; most analyzers depend on it)
4. Extractors, in buildFacts order: `license`, `thirdParty.extractDependencies`, `framework`, `entryPoint`,
   `setup.extractRunCommands`, `envVars`, `externalApi`, `secrets` (maskSecret first), `demoLink`, `aiSignals`, `eventWindow`
5. `facts/buildFacts.ts`
6. All `check*` functions (one analyzer at a time; unskip its tests)
7. `rules/engine.ts` + `rules/index.getPack` (+ unskip `src/rules/packs.test.ts`)
8. `scorecard/scorecard.ts`
9. `disclosure/draft.ts`
10. `drill/generateQuestions.ts`, `drill/score.ts`
11. `pipeline.ts`, then unskip `src/core/pipeline.test.ts` (END-TO-END acceptance on both fixtures; the expected
    status table there is the definition of correct behaviour)
12. `github/cache.ts`, then `github/fetchSnapshot.ts` with an injected `fetchImpl` (write the `it.todo` tests). No real network in tests.
13. UI behaviour in screens/components (TODOs in each file): validation, token field, grouping, copy button,
    drill interaction, focus management. Keep props unchanged.
14. Design pass (Opus) using `docs/DESIGN.md`.

## 5. Definition of done (per module)

| Module | Done when |
|---|---|
| Any stub | No `notImplemented` left; all its `it.skip` turned into `it` and passing; `it.todo` written where listed |
| Analyzers | Pure, synchronous, never throw on any snapshot (including empty files map); evidence snippets <= 160 chars and secret-masked |
| secrets | No raw secret value can reach any returned object (test: `JSON.stringify(report)` does not contain the fake value) |
| aiSignals | Every message ends with `NO_AI_SIGNAL_DISCLAIMER` |
| buildFacts | Wraps each extractor; one failing extractor yields its empty value, not a crash |
| engine | Throwing analyzer -> `unknown` finding; evidence URLs pinned to the scanned sha |
| drill | Same input + seed -> deep-equal output; every question has 4 distinct options; `[]` for empty facts |
| fetchSnapshot | Exactly 3 API requests cold, 2 on cache hit; token only sent to api.github.com; all error codes mapped |
| pipeline | `src/core/pipeline.test.ts` passes for both fixtures |
| UI | Keyboard-only flow works end to end; axe-style checks: labels, roles, focus visible, `aria-live` for progress and copy |
| Whole app | `npm run build` and `npm test` green; `npm run dev` with "Use sample" works with the network disabled |

## 6. Edge cases (required behaviour)

| Case | Behaviour |
|---|---|
| Private or missing repo | GitHub returns 404 for both. Error `not-found-or-private`; copy explains judges also cannot open private repos |
| Rate limit (60/h unauthenticated) | `rate-limited` with local reset time; primary action "Use sample"; offer token field. Cache avoids repeat cost |
| Bad token | `bad-token`; suggest removing it |
| Empty repo | 409 on commits -> `empty-repo` |
| Empty or missing README | readme fails; dependent checks degrade gracefully (fail/warn, never crash); drill still runs from manifests |
| Monorepo | selectKeyFiles tier 7 fetches workspace manifests (depth <= 2); dependencies merge across manifests; entry points also searched in those dirs |
| Huge repo / truncated tree | `truncated.tree` from GitHub or MAX_TREE_ENTRIES; scorecard caveat; scan continues |
| More key files than budget | `truncated.files`; caveat "Only N of M text files were read" |
| Non-JS repos (Python, Go, Rust...) | Python fully supported (requirements/pyproject/Pipfile). Other ecosystems: license/README/disclosure/secrets/AI checks still work; dependency-based checks return `unknown` with an honest message |
| Binary or huge files | Never fetched (extension filter, size limit, NUL check) |
| URL pointing to a branch/subdir | `ref` is honoured for commits and tree; `subPath` is shown but the whole repo is checked (MVP) |
| Fixture mode | Works offline; evidence has no URLs; scorecard caveat "bundled sample data" |
| Abort | Cancel aborts all in-flight fetches; state returns to landing without error |

## 7. Error-state UX

Errors render on the Landing screen as `ErrorBanner` (role="alert") with copy from `ui/errorCopy.ts`, keeping
the user's URL and pack selection (`lastInput`). The token is never kept, so the user must paste it again. Each
error has exactly one primary action: `edit-url` (focus URL field), `use-sample` (run sample-weak), `add-token`
(open the token field), `retry` (re-run last input). Partial problems (a raw file 404, truncated tree) are not
errors. They appear as scorecard caveats.

## 8. Security and privacy rules

- Token: typed into a password field, passed through `CheckInput` to `fetchSnapshot`, held in `App` `tokenRef` only
  during a scan. Never stored in reducer state, never in sessionStorage/localStorage, never in URLs, never logged,
  and never sent to raw.githubusercontent.com.
- Secrets: masked at detection time (`maskSecret`). Evidence snippets for secrets are the masked value only.
- No third-party requests except api.github.com and raw.githubusercontent.com. Demo links are classified, never fetched.
- No analytics, no cookies.

## 9. Known limitations (shown in the product; keep in sync with `PRODUCT_LIMITATIONS` in config.ts)

1. AI-use detection only sees visible signals (co-author trailers, AI bot authors, generated-with footers, AI config
   files, README mentions). **No AI signal found does not prove no AI was used.**
2. The comprehension drill is deterministic and built from repository facts. It may be short or simple for tiny repos.
3. GitHub allows 60 unauthenticated API requests per hour per IP. A scan uses about 3. An optional token raises the limit.
4. Public repositories only. At most 25 key files are read, so large repositories are checked partially.
5. Secret scanning is pattern-based on the files read. It can miss secrets and can flag test values.
6. Not affiliated with any hackathon and not a guarantee of eligibility. Always read the official rules.

## 10. Extension points (not in MVP)

- `QuestionProvider` in `drill/generateQuestions.ts`: optional LLM-generated questions (user key, memory only, opt-in).
- Custom rule packs: `validateRulePack` already accepts unknown JSON, so a "paste your own pack" textarea can reuse it.
- New analyzers: add a file, add the id to `AnalyzerId` in types.ts and to `ANALYZERS` in the registry.

## 11. Decisions made in the skeleton

- A 15th analyzer `publicRepo` exists because generic-devpost requires a public repo.
- `Rule.params` (optional) lets packs tune analyzers (`requireOsi`, `requireVideo`, `minWords`, `passRatio`) without code.
- A repo metadata request (`GET /repos/{o}/{r}`) is added: it is the only reliable source for default branch, private
  flag, GitHub's license detection and homepage (often the demo link). The total is still 3 API requests.
- Tests that define behaviour are `it.skip` with full assertions (not failing tests), so `npm test` stays green
  until each module is implemented.
- Toolchain uses current major versions (Vite 8, Vitest 5, TypeScript 5.9) because older Vitest releases have open
  security advisories. React stays on 18 as required.
- `RulePack.notes?: string[]` (optional) carries plain-language pack notes (deadline, unknown start date, unverified event
  link). The Results screen shows them under the header. The launchpad-hacks pack keeps `event.url` null and puts the
  event page in a note labelled "unverified link; see the official Devpost page".
- Added `redactSnapshot()` (analyzers/secrets.ts): the pipeline returns a snapshot whose file text and commit messages
  have secret values masked and committed `.env` contents dropped. The raw snapshot stays only in the tab-memory cache
  (`github/cache.ts`, never written to browser storage, cleared by the footer's "Clear cache" button or a reload) so that
  secret detection still works on a cache hit.
- `runCheck` accepts `fixtureDelayMs` (default 150) so tests run instantly.
- Design and QA pass (Opus): `Finding` gained `description` (copied from the rule) and `lookedIn` (where the check
  searched, from `analyzers/where.ts`) so FAIL/UNKNOWN rows still name the files checked. The snapshot cache moved from
  sessionStorage to tab memory. `#sample-weak` / `#sample-strong` in the URL open a bundled sample directly (offline).


## 7. Post-MVP features (all client-side, memory only)

| Feature | Where | Notes |
|---|---|---|
| Custom rule pack | `rules/validatePack.ts`, `rules/customPack.ts`, Landing | Validated before any scan; held in module memory; Results and exports say "Custom pack (your JSON, not verified by Judge-Ready)". Format: `docs/RULE_PACK_FORMAT.md` (a test keeps its analyzer list equal to the registry). |
| Report export | `core/report/markdown.ts`, `ReportToolbar` | Evidence snippets are not copied; secrets are already masked in report data (tested against the weak fixture). No badge images. |
| Judge Q&A prep | `core/qa/generateQa.ts`, `QaPrep` | Question skipped when its facts are missing; evidence never includes secret values; scaffolds are `[[FILL IN: ...]]` placeholders. |
| Compare with previous check | `core/compare/*`, `SincePanel` | Keyed by repo + pack; stores small summaries (rule statuses, readiness, drill score). Lost on reload. |
