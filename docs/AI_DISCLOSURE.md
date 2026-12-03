# AI use disclosure

Judge-Ready was built with AI assistance. This page says which tools were used, for what, and what the human author
did. It is written to match the commit history: commits made with Claude Code carry a `Co-Authored-By: Claude ...`
trailer, and Judge-Ready's own AI-signal check reports this repository accordingly.

## Tools

| Tool | Model | What it did |
|---|---|---|
| Claude Code (Anthropic) | Claude Opus | Architecture and structure: type contract, module boundaries, specifications and acceptance tests, rule packs, design tokens and design brief. Later: the visual design pass (layout, typography, components, motion), QA (screenshot review at desktop and phone widths, analyzer false-positive and false-negative review, extra tests) and documentation. |
| Claude Code (Anthropic) | Claude Sonnet | Implementation of most modules against the Opus contract: analyzers, GitHub client, rules engine, scorecard, disclosure draft, drill and UI behaviour. |

Other AI tools: ChatGPT and Gemini were used only for second opinions and critique during idea selection and review (they never wrote code in this repository). Claude (chat) was used for web research on prior art and for planning.

Demo video: the voiceover was generated with the Kokoro text-to-speech model (Apache-2.0) and the screen capture was scripted with Playwright; the video shows the bundled fictional sample reports. Neither tool is part of the app or a dependency.

## Human role

- jinnat55 chose the problem, set the requirements and constraints (client-side only, no paid APIs, honest
  limitations), chose between the options the AI proposed, reviewed the output, ran the app and
  made the final decisions.
- The LaunchPad Hacks requirements in the rule pack were checked against the official event page by the author on
  the date in the pack (`verifiedAt`).

## What AI does not do in the product

- No AI model runs inside Judge-Ready. The checks and the comprehension drill are deterministic code.
- No user data is sent to any AI service. The app only contacts api.github.com and raw.githubusercontent.com.

## Event-window work

- Hackathon: LaunchPad Hacks (Hack4TodayOrg, Devpost)
- Work period: 2026-10-16 (hacking opens) to 2026-12-04 (submission deadline 2026-12-04 17:00 America/New_York)
- All code, tests, design and documentation in this repository were created during the event window; the commit
  history shows the dates. Pre-event work: none in this repository (the repository was created empty on 2026-12-03). Idea research and prior-art research happened in chat before the first commit and are not part of the code.
