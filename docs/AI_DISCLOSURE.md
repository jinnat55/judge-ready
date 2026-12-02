# AI use disclosure

Judge-Ready was planned and built with AI assistance. This document describes what the AI did and what the human
author did.

## Tools

| Tool | Model | Role |
|---|---|---|
| Claude Code (Anthropic) | Claude Opus | Architecture and skeleton: type contract, module boundaries, stubs with specifications, acceptance tests, rule packs, design tokens and design brief. Later: visual design pass, testing and review |
| Claude Code (Anthropic) | Claude Sonnet | Implementation of most modules against the Opus contract (analyzers, GitHub client, drill, UI behaviour) |

Commits made with Claude Code carry a `Co-Authored-By` trailer, so this is visible in the history. Judge-Ready's
own AI-signal check reports this repository accordingly.

## Human role

- jinnat55 chose the problem, set the requirements and constraints (client-side only, no paid APIs, honest
  limitations), reviewed the output, ran the app and made the final decisions.
- The rule-pack requirements for LaunchPad Hacks were checked against the official event page by the author.

## What AI did not do

- No AI model runs inside the product. The checks and the comprehension drill are deterministic code.
- No user data is sent to any AI service.

## Event-window work

TODO: fill in before submission.

- Hackathon: LaunchPad Hacks (Hack4TodayOrg, Devpost)
- Work period: [[FILL IN: start date]] to [[FILL IN: end date]]
- Everything in this repository was created during the event window: [[FILL IN: confirm, or list any pre-existing parts]]
