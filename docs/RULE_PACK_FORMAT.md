# Rule pack format

A rule pack is one JSON object. Judge-Ready bundles two packs; on the start screen you can also paste or upload your own
("Use your own rule pack (JSON)"). A custom pack is read in your browser, kept in memory for this tab only, and is never
uploaded or stored. Judge-Ready does not verify what a custom pack says: the rules, severities and source notes are yours.
Results show it as "Custom pack (your JSON, not verified by Judge-Ready)".

Use "Download template" on the start screen to get the generic Devpost pack as a starting point.

## Limits

- At most 200 KB of JSON and 60 rules.
- Unknown keys are ignored. The keys `__proto__`, `constructor` and `prototype` are always dropped.

## Top-level fields

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string | yes | Non-empty. |
| `name` | string | yes | Shown on the results screen. |
| `version` | string | yes | Your own version label. |
| `description` | string | yes | One sentence. |
| `event` | object | yes | See below. |
| `judgingCriteria` | array | yes | May be empty. Each item: `id` (string), `name` (string), `weight` (number, 0 or more). |
| `verifiedAt` | ISO date or null | yes | Use `null` if you have not checked the pack against the official rules. |
| `notes` | array of strings | no | Shown under the results header. `https://` links become links. |
| `rules` | array | yes | 1 to 60 rules. |

### `event`

| Field | Type | Notes |
|---|---|---|
| `name` | string | Required, non-empty. |
| `url` | string or null | Must start with `http://` or `https://`. |
| `host` | string or null | |
| `startsAt` | ISO date or null | `"2026-12-01"` or `"2026-12-01T10:00:00Z"`. When both dates are set, commits before and inside the window are counted. |
| `endsAt` | ISO date or null | Must not be before `startsAt`. |
| `studentOnly` | boolean or null | |

## Rules

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string | yes | Kebab-case (`my-rule-1`), unique in the pack. |
| `title` | string | yes | Non-empty. |
| `severity` | string | yes | `blocker`, `warning` or `info`. Blockers weigh 3 and warnings 1 in the readiness snapshot; info rules are not scored. |
| `description` | string | yes | What the rule checks. |
| `whyItMatters` | string | yes | |
| `sourceNote` | string | yes | Where the requirement comes from (rules page, link, or "my own recommendation"). |
| `analyzerId` | string | yes | One of the analyzer ids below. |
| `fixHint` | string | yes | What the team should do. |
| `params` | object | no | Values must be strings, numbers, booleans or short arrays of those. See the analyzer table. |
| `judgeView` | string | no | `find-demo`, `run-it`, `understand-problem` or `see-disclosures`. Groups the rule under one of the four judge questions. |

## Analyzer ids

<!-- ANALYZER-LIST:START -->
| `analyzerId` | What it checks | `params` |
|---|---|---|
| `license` | A license file is present; by default it must be OSI-approved. | `requireOsi` (boolean, default true) |
| `readme` | A README exists and has enough substance. | `minWords` (number, default 80) |
| `setup` | The README (or a script) tells a judge how to run the project. | none |
| `aiDisclosure` | The README or a docs file discloses AI tool use. | none |
| `thirdParty` | Declared dependencies are mentioned in the docs. | `includeDev` (boolean, default false), `passRatio` (number, default 0.8) |
| `limitations` | The README has a limitations section. | none |
| `secrets` | Flags patterns resembling common secrets in the files that were read. Values are always masked. | none |
| `demoLink` | A demo or video link is present. | `requireVideo` (boolean, default false) |
| `eventWindow` | The README says what was built during the event; reports commit-timeline evidence. | none |
| `aiSignals` | Reports visible AI-use signals (commit trailers, bot authors, config files, README mentions). | none |
| `entryPoint` | An entry point can be identified. | none |
| `envVars` | Environment variables the code reads are documented. | none |
| `externalApi` | External services the code calls are identified and documented. | none |
| `framework` | The framework or build tool can be identified. | none |
| `publicRepo` | The repository is public. | none |
<!-- ANALYZER-LIST:END -->

## Minimal example

```json
{
  "id": "my-hackathon",
  "name": "My hackathon pack",
  "version": "0.1.0",
  "description": "Checks I care about before I submit.",
  "event": { "name": "My Hackathon", "url": null, "host": null, "startsAt": null, "endsAt": null, "studentOnly": null },
  "judgingCriteria": [],
  "verifiedAt": null,
  "rules": [
    {
      "id": "has-license",
      "title": "Open-source license",
      "severity": "blocker",
      "description": "A license file is present.",
      "whyItMatters": "The rules ask for an open-source license.",
      "sourceNote": "Rules page, section 4 (my reading).",
      "analyzerId": "license",
      "fixHint": "Add a LICENSE file (MIT is a common choice).",
      "params": { "requireOsi": true }
    }
  ]
}
```

## Example with window dates and a judge view

```json
{
  "id": "spring-jam",
  "name": "Spring Jam",
  "version": "1.0.0",
  "description": "Spring Jam repository checks.",
  "event": {
    "name": "Spring Jam", "url": "https://example.com/spring-jam", "host": "Example Org",
    "startsAt": "2026-03-01T00:00:00Z", "endsAt": "2026-03-15T23:59:00Z", "studentOnly": false
  },
  "judgingCriteria": [{ "id": "idea", "name": "Idea", "weight": 2 }],
  "verifiedAt": "2026-02-20",
  "notes": ["Rules: https://example.com/spring-jam/rules"],
  "rules": [
    {
      "id": "built-in-window",
      "title": "Work during the event is identified",
      "severity": "warning",
      "description": "The README separates new work from earlier work.",
      "whyItMatters": "Judges compare the commit history with the event dates.",
      "sourceNote": "Spring Jam rules, eligibility paragraph.",
      "analyzerId": "eventWindow",
      "fixHint": "Add a 'Built during the event' section.",
      "judgeView": "see-disclosures"
    }
  ]
}
```

Errors are reported with JSON paths, for example `$.rules[2].severity: "critical" is not one of blocker, warning, info.`
A pack with any error is not used and no scan starts.
