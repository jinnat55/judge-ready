# Cut list (drop from the top if time runs out)

The MVP core is protected: fixtures, analyzers, launchpad-hacks pack, scorecard, judge view, disclosure draft, drill,
and offline samples. Cut these items in this order.

1. **LLM extension point UI**: keep the `QuestionProvider` interface only; no settings or UI.
2. **Custom rule-pack paste** (textarea + `validateRulePack`): already out of MVP; do not start it.
3. **generic-devpost pack**: hide it from the picker (`PACK_OPTIONS`) and keep the JSON. LaunchPad Hacks stays.
4. **Pointer tilt on the docket card and the card flip in the drill**: keep static depth (shadows, glass).
5. **Scanning file-path ticker**: keep the step list and the counter.
6. **Markdown preview tab in the disclosure panel**: keep raw markdown + copy button.
7. **Per-category bars on the drill result**: keep the score + weak-area list.
8. **pyproject/Pipfile parsing**: keep package.json + requirements.txt (note it in limitations).
9. **Monorepo tier in selectKeyFiles**: check root only (note it in limitations).
10. **sessionStorage cache**: fixtures already cover rate limits (note the higher API usage).

Never cut: secret masking, the "No AI signal found does not prove no AI was used" disclaimer, the honest limitations
section, keyboard accessibility, or the offline samples.
