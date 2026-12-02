# Judge-Ready design brief

Tokens live in `src/ui/tokens.css`. Use tokens only. Do not add raw hex values in components.

## Concept: "Night Chambers"

The participant stands in front of the judges' bench late at night before the deadline. The interface should feel
like a calm, well-lit chamber: deep ink-teal walls, brass fittings, and verdicts lit like small lamps. It should feel
serious, fair and reassuring, with no hype.

### Palette rationale

- **Ink teal (#070D10 to #24464F)** instead of pure black or the common purple AI gradient. It is cool, deep, and
  gives glass layers a visible tint, so depth reads clearly.
- **Brass (#D8B46A)** is the only brand accent: gavel and bench fittings, the "official" feel. It is used for primary
  actions, the score dial rim and focus on hero elements. It is warm against the cool ink, so it stands out without neon.
- **Verdict lights** are reserved for meaning: jade = pass, saffron = warn (deliberately more orange than brass so
  the two are never confused), coral = fail, steel blue = info, slate = unknown. Status never relies on color alone:
  always use icon + word.
- **Libre Caslon Text** for headings and score numerals: Caslon is the face of printed rules and court papers, which
  gives the "legal document" voice. **Atkinson Hyperlegible Next** (Braille Institute) for body text: built for
  legibility, which suits a product about clarity and accessibility. Both are self-hosted woff2 files under
  `src/ui/fonts/` (SIL OFL 1.1, disclosed in DEPENDENCIES.md), so nothing is fetched from a CDN and offline use works.
  Code uses the system mono stack.

All text pairings meet WCAG AA (most meet AAA). The contrast ratios are listed in comments in tokens.css.

## Depth system (subtle 3D, realistic)

- Three glass layers (`--jr-glass-1..3`) with backdrop blur, a 1px top highlight (`--jr-glass-highlight`) and a
  bottom inner shade. Together these make a surface read as a physical pane.
- Shadows combine ambient and key light (`--jr-shadow-1..3`) and are cool-tinted, never grey-black blobs.
- Interactive elements lift by 2px on hover and press in (inner shadow) on active.
- The page background uses two soft radial light sources (teal top-left, faint brass top-right) to suggest a room.
- One optional grain overlay (`--jr-noise-opacity`) to avoid flat banding.
- With no backdrop-filter, or with prefers-contrast: more, surfaces fall back to solid fills (already in tokens).

## Motion

- Default `--jr-dur-base` (240 ms) with `--jr-ease-out`. Lists stagger by `--jr-stagger`.
- One "moment" per screen at most (below). No looping animations except the scanning indicator.
- `prefers-reduced-motion: reduce` sets all durations to 0, removes lift and tilt, and shows final states at once.
  This is already wired in the tokens. Components must use the tokens and must not hardcode durations.

## Screen-by-screen brief

### 1. Landing / Input

- Feel: an invitation to approach the bench. Confident, quiet.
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

## As built (design pass)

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
