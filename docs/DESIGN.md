# Judge-Ready design brief

Tokens live in `src/ui/tokens.css`. Use tokens only. Do not add raw hex values in components.

## Concept: "Launch morning" (light, default) and "Night chambers" (dark)

Submitting a hackathon project is a launch. The interface is the launch site at dawn: a bright sky, frosted glass
instruments with real depth, and a brass readiness dial. It should feel optimistic, clear and fair, with no hype.
The original dark look is kept as the "Night chambers" theme (the evening before the launch).

### Themes

- `src/ui/theme.ts` writes `data-theme="light|dark"` on `<html>` before the first render. Default follows
  `prefers-color-scheme` and keeps following it until the header toggle is used. The choice lives in memory only
  (no browser storage), so a reload starts from the system setting again.
- `tokens.css` defines every colour once per theme under the same names. Components use semantic tokens only:
  `--jr-surface-*`, `--jr-line*`, `--jr-text*`, `--jr-glass-*`, status ink (`--jr-pass`...) vs status LED fill
  (`--jr-pass-led`...), dial and scene tokens (`--sc-*`). No per-component theme forks.
- The toggle is a button with `aria-pressed` and the visible label "Dark theme" (visually hidden below 600 px).

### Palette (light)

| Role | Value | Note |
| --- | --- | --- |
| Page haze | #EAF1F7 | cool morning haze, with peach and sky radial light |
| Ink text | #0E2238 | 14.1:1 on page, 15.4:1 on glass |
| Secondary / muted text | #394C62 / #4E6177 | 7.7:1 / 5.6:1 on page |
| Brass (fills) | #D9AD57 ramp | primary buttons, dial bezel, rocket nose; dark text on it (10:1+) |
| Bronze (brass as text, links) | #7A5212 | 6.0:1 on page |
| Pass / warn / fail / unknown ink | #076B45 / #9E4400 / #B8261C / #4E5F74 | all >= 5.5:1 on page, >= 4.7:1 on tints |
| LED fills | #24C77F / #FF9D2E / #F24C3F / #9FB0C3 | lamps, badges, dial arc, bars: never used for text |
| Focus ring | #1B5FD6 with a 2px white gap | 5.0:1 on page |

Status is never colour-only: every badge, lamp and tile carries an icon and a word (PASS / WARNING / FAIL / UNKNOWN,
Yes / Partly / No). Dark theme values are the original Night chambers set (see tokens.css).

### Typography

**Libre Caslon Text** (display, numerals) and **Atkinson Hyperlegible Next** (body), both self-hosted woff2 under
`src/ui/fonts/` (SIL OFL 1.1, disclosed in DEPENDENCIES.md). Hero title uses `--jr-text-hero` (fluid, 2.4 to 4.6rem,
tight leading and tracking); panels use the 1.25 scale. Code uses the system mono stack.

## Depth system (3D, realistic)

- Glass layers (`--jr-glass-1..3`) with backdrop blur, a white top sheen (`--jr-glass-sheen`), a 1px highlight and a
  bottom inner shade. Inset tiles (`--jr-surface-inset`) and recessed wells (`--jr-well`) give three physical levels.
- Shadows combine ambient and key light and are navy-tinted in light, near-black in dark.
- Hero plates (docket form, scorecard) rest at a slight perspective tilt that follows a fine pointer.
- Tactile states: hover lifts 2px, press scales to 0.985 and sinks (inner shadow), radios pop with a spring, the copy
  button stamps green, the verdict badge settles and glows once, the dial counts up.
- With no backdrop-filter, or with prefers-contrast: more, surfaces fall back to solid fills (in tokens).

## The scenery (signature element)

`src/ui/components/LaunchScene.tsx` + `src/ui/scene.css`. Decorative only (`aria-hidden`), no dependencies, no
external assets: everything is inline SVG generated in code.

- Composition, far to near: sky gradient with sun (moon at night) halo, light rays, stars (dark only), far clouds,
  three low-poly mountain ranges, near clouds, near hills, ground plane in one-point perspective, the launch site
  (pad, lattice tower, status board, service arms, an original unmarked rocket), foreground wisps, a fade into the page.
- Low-poly ranges are generated from a seeded RNG: alternating peaks and valleys split into lit (sun side) and shaded
  facets with varied opacity. Atmospheric perspective: each nearer range is darker, more saturated and less hazy, and a
  haze gradient sits at every range's foot.
- Depth: each layer is `translateZ(-z) scale(1 + z/1200)` inside one `perspective: 1200px`, so the composition is exact
  at rest. The pointer moves `perspective-origin` (lerped in rAF, only while moving), so far layers shift more than
  near ones: real parallax on the compositor, no layout work.
- Readiness story: the four tower lamps mirror the judge's four lamps (unlit on Landing). On Results a "Ready" verdict
  swings the arms clear, lights the engine, billows steam and lifts the rocket once (about 4 s, then holds); "Almost"
  and "Not ready" keep it clamped with an amber or red beacon pulsing.
- Variants: `hero` (Landing, full-bleed behind the header, copy and form) and `compact` (Results masthead).
- Motion budget: only transform and opacity animate. Cloud drift is driven at 4 updates a second (sub-pixel steps) instead
  of a per-frame loop, because a 60 fps loop recomposites every layer and the frosted glass above it. Paused when the tab
  is hidden or the scene is off screen (IntersectionObserver). Reduced motion: no parallax, no drift, final states shown.
- Small screens (<= 600px): no rays, far clouds or wisps; parallax off on touch.
- Print: the scene is hidden; the print sheet is white with black text.
- Measured (headless Chromium, software rendering, 1440x900, pointer moving for 3 s): about 18 ms average frame time on
  Landing and on Results during lift-off; with GPU compositing it is lower.

## Motion

- Default `--jr-dur-base` (240 ms) with `--jr-ease-out`. Lists stagger by `--jr-stagger`.
- One "moment" per screen at most (below). No looping animations except the scanning indicator.
- `prefers-reduced-motion: reduce` sets all durations to 0, removes lift and tilt, and shows final states at once.
  This is already wired in the tokens. Components must use the tokens and must not hardcode durations.

## Screen-by-screen brief

### 1. Landing / Input

- Feel: launch morning. Confident, bright, quiet.
- Layout: a full-bleed stage (CSS grid with named lines) holds the scene, header, hero copy, a "runway" row where the
  rocket stands, and the docket form floating on the right as frosted glass over the scenery. Below 960 px the docket
  moves under the runway and overlaps the ground. Under the stage: the four judge questions as unlit lamp cards,
  then the samples.
- Hero: display-serif headline "See your repo through a judge's eyes" and a one-line subhead.
- Main control: one large glass "docket card" (`--jr-glass-2`, brass hairline border) holding the URL field,
  the rule-pack radio cards (each a small glass tile showing pack name, host, and "4 equal criteria" or similar),
  the primary brass button "Check repository", and secondary buttons "Check this repo" and "Try a sample".
- Advanced token field collapsed in a `<details>`, with the privacy note always visible when it is open.
- 3D moment: the docket card tilts gently toward the pointer (max `--jr-tilt-max`, disabled for reduced motion and
  touch devices).
- Footer: a short "Runs entirely in your browser. No sign-in, no server." line and the limitations link.

### 2. Scanning

- Feel: the clerk checking the file. Purposeful and transparent.
- A vertical stepper (`SCAN_STEPS`). The current step has a soft brass glow, done steps get a jade check, and pending
  steps are muted.
- During "Reading key files", a file counter and a ticker of file paths in mono (fade in, max 5 visible).
- A "Served from cache" chip when relevant. A Cancel button that is always reachable.
- 3D moment: a stack of three thin glass "pages" that shuffle slightly while the scan runs (static when reduced motion).
- Everything is in an `aria-live="polite"` region. Announce step names, not every file.

### 3. Results

- Feel: the verdict. Clear hierarchy, nothing hidden.
- Masthead: the compact scene behind the header, title and scan details; the tower lamps and rocket show the verdict.
  The report content slides up over the scene's fade.
- Hero scorecard (`--jr-glass-2`, `--jr-shadow-3`): a circular readiness dial with a brass rim and a fill in the
  verdict color, a serif score number (`--jr-text-score`), a verdict chip (Ready / Almost / Not ready), and counts per
  status. The caveats sit directly under it in secondary text. They are never hidden.
- 3D moment: the dial counts up over `--jr-dur-score` and the verdict chip "settles" with `--jr-ease-spring`.
- "The judge's first 2 minutes": four large tiles in a 2x2 grid (1 column on mobile), each with a yes/partly/no lamp,
  the question and a one-line detail.
- "Top 3 fixes": numbered cards with fixHint and a link to the evidence.
- Rule compliance: groups Blockers, Warnings and Info. Rows are expandable (`<details>` or a button with
  aria-expanded) and show status icon + word, title, message, "why it matters", "source", and evidence links that open
  GitHub at the exact line.
- AI-use signals panel: a tool list with evidence chips. The disclaimer is always visible in normal text size.
- Disclosure draft: a tabbed "Preview | Markdown" view with placeholders highlighted (saffron underline). The copy
  button announces "Copied".
- Primary CTA at the bottom: "Can you defend your project?" (brass button).
- Fixture runs show a persistent "Sample data" badge in the header.

### 4. Drill

- Feel: a mock Q&A with a judge. Focused, one question at a time, no clutter.
- A centered question card (`--jr-glass-2`). The prompt is in serif. The four options are glass tiles in a
  radiogroup that responds to arrow keys.
- After an answer, the chosen tile lights jade or coral (with icon + word), the correct tile is marked, and the
  explanation with an evidence link slides in. A "Next" button follows.
- A progress bar of thin brass segments at the top.
- Final screen: a serif "Comprehension score", per-category bars, weak-area cards with tips and file links, and a
  note when data is insufficient. Buttons: "Try again" and "Back to results".
- 3D moment: the question card flips (rotateY) to the next question. When reduced motion is on, it cross-fades with
  a 0 ms duration.

## As built (first design pass, dark only; superseded where the sections above differ)

- Signature element: the readiness "plate" (brass hairline frame, resting perspective tilt that follows a fine pointer)
  holding an instrument dial: brass bezel, recessed well, 50 ticks lit up to the score, glowing arc, Caslon numeral.
- Status badges are physical: a lit LED bulb with an icon plus the status word (PASS / WARNING / FAIL / UNKNOWN).
- Results order: header and pack notes, [readiness snapshot | judge's first 2 minutes], disclosure callout with a
  primary "Copy disclosure draft" button (jade "stamp" confirmation), top 3 fixes, rule compliance (each row shows
  status, rule id, one-line reason, where it was found or looked, and the fix), [AI signals | disclosure sheet], drill CTA.
- Every screen ends with a footer: one honest limitations line, the full limitations and privacy list, "Clear cache".
- Sample reports show a striped "DEMO DATA - NOT A LIVE REPOSITORY SCAN" banner on Results and Drill.
- Screenshots of every screen at 1440 px and 390 px are produced by a Playwright script kept outside the repository.

## Accessibility requirements (non-negotiable)

- WCAG 2.2 AA: text contrast >= 4.5:1, UI component contrast >= 3:1. Status is never conveyed by color alone.
- Full keyboard flow: Landing to Results to Drill to Results, with focus visible everywhere (`--jr-focus-ring`).
- On every screen change, move focus to the new `<h1>` and update `document.title`.
- Landmarks: one `<main>` per screen, headings in order, `aria-live` for scan progress and copy confirmation.
- Form fields have visible labels. Errors are linked with `aria-describedby`.
- Targets >= 24x24 CSS px (prefer 44 for primary actions).
- Respect `prefers-reduced-motion` and `prefers-contrast` (tokens already handle both).
- Layout works from 320 px wide to large desktop. No horizontal scrolling except in code blocks.
