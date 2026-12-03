# Judge-Ready

**See your hackathon repo through a judge's eyes.** Paste a public GitHub repository, pick a rule pack, and Judge-Ready
checks the repository against the hackathon's rules, drafts your disclosures, and quizzes you on your own project
before a judge does.

- **Live app:** https://jinnat55.github.io/judge-ready/ (no sign-in, no server)
- **Demo video:** [[ADD LINK BEFORE SUBMISSION]]
- **Built for:** LaunchPad Hacks (Hack4TodayOrg, Devpost)
- **License:** MIT

## The problem

Building software with AI help is fast. Submitting it well is still easy to get wrong. A judge usually opens your
repository first and asks four quick questions: Can I find a demo? Can I run it from the README? Do I understand the
problem? Are the required disclosures (AI use, third-party libraries, limitations, event-window work) there? Many
hackathons also ask follow-up questions about the code, and a project built mostly by an AI assistant can be hard to
explain.

Judge-Ready addresses both sides in one place: **submission evidence** and **project defensibility**.

## What it does

1. **Rule-compliance check.** Reads the public repository through the GitHub REST API and checks selected
   repository-level requirements from a rule pack (LaunchPad Hacks, or a generic Devpost pack). Every finding shows
   PASS / WARNING / FAIL / UNKNOWN, the file where evidence was or was not found, a reason, and a fix hint. UNKNOWN is
   never counted as a pass. Checks include license, README setup steps, AI-use disclosure, third-party library
   disclosure (README versus the declared dependencies), limitations, demo link, event-window statement, and a scan for
   patterns that resemble secrets (always masked).
2. **The judge's first 2 minutes.** Four lamps that answer the four questions above, plus a separate
   "repository readiness snapshot". It is a snapshot of selected checks, not a prediction of how judges will score.
3. **Disclosure draft.** A copy-paste draft built only from what was found. Anything unknown is marked
   `[[FILL IN: ...]]`; nothing is invented.
4. **AI signals.** Reports selected signals from commits (Co-Authored-By trailers, bot authors, "Generated with"
   footers). **No AI signal found does not prove that no AI was used**, and a signal does not prove who wrote the code.
5. **"Can you defend your project?" drill.** A multiple-choice quiz generated deterministically from repository facts
   (entry point, framework, dependencies, environment variables, files that call external services, how to run,
   license). Each question names its source file and explains the answer. A good score does not prove full
   understanding; it shows you can recall facts a judge is likely to ask about.
6. **Judge Q&A prep.** 8 to 12 open questions a judge could ask (how to run it, why this stack, what happens when an
   external service fails, where a setting is read, what was built during the event, how AI was used, known
   limitations, secrets, next steps), each with the files you can point to and a three-bullet answer scaffold of
   `[[FILL IN: ...]]` placeholders. Questions are skipped when the repository facts are missing; nothing is invented.
7. **Report export.** Download the whole report as Markdown, copy a one-line summary, or print / save as PDF. Secrets
   stay masked in every export.
8. **Your own rule pack.** Paste or upload a JSON pack ([format](docs/RULE_PACK_FORMAT.md)); it is validated with
   path-level errors, kept in memory only, and results are labelled "not verified by Judge-Ready".
9. **Since your last check.** On "Check again", see the readiness change, rules that started or stopped passing, and
   the drill score change if you retook the drill. Remembered in this tab's memory only.

## How it works

- 100% client-side static app: Vite, React 18, strict TypeScript, plain CSS. No backend, no paid API, no analytics.
- **No AI model runs inside the product.** All checks and the drill are deterministic code with seeded randomness.
- A scan makes three read-only requests to `api.github.com` (metadata, latest 100 commits, file tree) and downloads up
  to 25 key text files from `raw.githubusercontent.com`.
- Rule packs are JSON data (`src/rules/packs/`); a custom pack you paste is held in memory only. Each rule carries a source note pointing to the official wording.
- Fetched files stay in the tab's memory for up to an hour; they are never written to browser storage. There is a
  "Clear cache" button. An optional GitHub token is sent only to `api.github.com` and is forgotten after the scan.
- Bundled sample reports work fully offline and are labelled "DEMO DATA - NOT A LIVE REPOSITORY SCAN".

Architecture notes: `docs/ARCHITECTURE.md`. Design notes: `docs/DESIGN.md`.

## Run it yourself

```bash
npm install
npm run dev       # local dev server
npm test          # unit tests (Vitest)
npm run build     # static build in dist/
```

No environment variables are required. To try it without network access, open the app and choose a sample report, or
add `#sample-weak` / `#sample-strong` to the URL.

## Honest limitations

- Checks are heuristics over README text and manifests. They can miss things and can flag things wrongly.
- Public repositories only. A rule pack is a summary of the official rules; always read the official rules. A custom
  pack is your own JSON: its format is checked, its content is not.
- Q&A prep and the compare panel are built from the same heuristics, so they inherit the same gaps; the answer
  scaffolds are placeholders for you to fill, not answers.
- AI detection is signals only and cannot prove anything.
- The secret scan flags patterns that resemble common secrets. It cannot find every secret, and a secret in a public
  repository is already exposed: rotate it.
- The drill is deterministic, so tiny repositories produce few questions, and it measures recall, not skill.
- Dependency checks cover declared dependencies in supported manifests, not every runtime integration.
- Commit timestamps can be changed, so event-window results are evidence, not proof.
- GitHub allows 60 unauthenticated REST requests per hour; secondary limits may differ. Without a token, a few scans
  per hour is the limit.
- This tool cannot promise eligibility or a prize and is not affiliated with any hackathon.
- Real-repository behaviour was verified on this project's own repository on the live site. Private, empty and very
  large repositories were tested against mocked GitHub responses only.
- The narrow audience (hackathon participants) limits how widely it is useful.

## AI use disclosure

This project was built with AI assistance: Claude Opus (architecture, design, QA) and Claude Sonnet (most of the
implementation) through Claude Code, with ChatGPT and Gemini used only for second opinions on the idea. The author
chose the problem, set the constraints, reviewed the results and made the decisions. Details, including what AI does
and does not do in the product: [`docs/AI_DISCLOSURE.md`](docs/AI_DISCLOSURE.md).

## Third-party libraries

Runtime: `react` and `react-dom` 18.3.1 (MIT). Fonts bundled in the repo: Libre Caslon Text and Atkinson Hyperlegible
Next (SIL OFL 1.1). Build and test tools: Vite, Vitest, TypeScript and type packages. Full list with versions and
licenses: [`docs/DEPENDENCIES.md`](docs/DEPENDENCIES.md).

## Event-window work

Built for LaunchPad Hacks. The hacking window opened 2026-10-16 and the submission deadline is 2026-12-04 17:00
America/New_York. This repository was created empty on 2026-12-03 and all code in it was written inside the window; the
commit history shows the dates. Idea research happened in chat before the first commit.

## Similar tools

Related projects exist, and Judge-Ready is not unique in either half. ProofFlow Agent audits hackathon submissions
with a Gemini-powered server workflow. Examen, VibeCheck and CodeQuiz quiz you on your own code but need an AI coding
assistant. What we did not find in the products we reviewed is the combination here: paste a URL, no install, no LLM,
and a checklist tied to a hackathon rule pack. The review was not exhaustive.
