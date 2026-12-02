import type { Finding, FindingStatus, JudgeAnswer, JudgeQuestionId, JudgeViewItem, RepoFacts, RepoSnapshot, RulePack, ScoreCard } from '../types';
import { PROBLEM_HEADING_RE, countWords, introWords } from '../analyzers/readme';

/** Severity weights for readinessScore. info is never scored. FINAL. */
export const SEVERITY_WEIGHT = { blocker: 3, warning: 1, info: 0 } as const;
/** Status credit. unknown is excluded from numerator AND denominator. FINAL. */
export const STATUS_CREDIT = { pass: 1, warn: 0.5, fail: 0 } as const;

/**
 * readinessScore = round(100 * Σ(weight*credit) / Σ(weight)) over findings with severity != info and status != unknown;
 *   100 if the denominator is 0.
 * verdict: 'not-ready' if any blocker has status 'fail'; else 'ready' if readinessScore >= 85 and no blocker 'warn';
 *   else 'almost'.
 * topFixes: see ScoreCard.topFixes docs.
 * caveats (append in this order when applicable):
 *   snapshot.source==='fixture' -> 'This is bundled sample data, not a live repository.'
 *   truncated.tree -> 'The repository tree was truncated by GitHub; some files were not seen.'
 *   truncated.files -> `Only ${coverage.filesScanned} of ${coverage.textFilesInTree} text files were read.`
 *   truncated.commits -> 'Only the latest 100 commits were checked.'
 *   always -> 'Automated checks can be wrong. Always read the official rules.'
 */
export function buildScoreCard(findings: readonly Finding[], facts: RepoFacts, snapshot: RepoSnapshot, pack: RulePack): ScoreCard {
  let num = 0;
  let den = 0;
  const counts: Record<FindingStatus, number> = { pass: 0, warn: 0, fail: 0, unknown: 0 };
  let blockerFails = 0;
  let blockerWarns = 0;
  for (const f of findings) {
    counts[f.status]++;
    if (f.severity === 'blocker' && f.status === 'fail') blockerFails++;
    if (f.severity === 'blocker' && f.status === 'warn') blockerWarns++;
    if (f.severity === 'info' || f.status === 'unknown') continue;
    const w = SEVERITY_WEIGHT[f.severity];
    num += w * STATUS_CREDIT[f.status];
    den += w;
  }
  const readinessScore = den === 0 ? 100 : Math.round((100 * num) / den);
  const verdict: ScoreCard['verdict'] =
    blockerFails > 0 ? 'not-ready' : readinessScore >= 85 && blockerWarns === 0 ? 'ready' : 'almost';

  const rank = (f: Finding): number => {
    if (f.status !== 'fail' && f.status !== 'warn') return -1;
    const table: Record<string, number> = {
      'blocker:fail': 0, 'warning:fail': 1, 'blocker:warn': 2, 'warning:warn': 3, 'info:fail': 4, 'info:warn': 5,
    };
    return table[`${f.severity}:${f.status}`] ?? -1;
  };
  const topFixes = findings
    .map((f, i) => ({ f, i, r: rank(f) }))
    .filter((x) => x.r >= 0)
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .slice(0, 3)
    .map((x) => x.f);

  const caveats: string[] = [];
  if (snapshot.source === 'fixture') caveats.push('This is bundled sample data, not a live repository.');
  if (snapshot.truncated.tree) caveats.push('The repository tree was truncated by GitHub; some files were not seen.');
  if (snapshot.truncated.files) caveats.push(`Only ${facts.coverage.filesScanned} of ${facts.coverage.textFilesInTree} text files were read.`);
  if (snapshot.truncated.commits) caveats.push('Only the latest 100 commits were checked.');
  caveats.push('Automated checks can be wrong. Always read the official rules.');

  return {
    readinessScore,
    verdict,
    counts,
    blockerFails,
    judgeView: buildJudgeView(findings, facts, snapshot, pack),
    topFixes,
    caveats,
  };
}

/**
 * The 4 "first 2 minutes" questions, ALWAYS in this order with these exact question strings:
 *  find-demo:          'Can a judge find a demo in under 2 minutes?'
 *      yes: README has a video or live-demo link in the first 40 lines or in a section whose heading matches /demo/i;
 *      partly: a demo link exists elsewhere (incl. repo homepage); no: none.
 *  run-it:             'Can a judge run it from the README?'
 *      yes: setup-type finding pass AND >= 1 entry point; partly: run commands exist but not in README, or setup warn; no: otherwise.
 *  understand-problem: 'Can a judge understand the problem it solves?'
 *      yes: README preamble >= 30 words OR a PROBLEM_HEADING section with >= 30 words;
 *      partly: only the repo description, or a README with shorter text; no: no README and no description.
 *  see-disclosures:    'Can a judge see the required disclosures?'
 *      yes: all findings whose rule.judgeView === 'see-disclosures' pass; partly: none fail; no: any fail.
 * relatedRuleIds: ids of pack rules with matching judgeView.
 */
export function buildJudgeView(findings: readonly Finding[], facts: RepoFacts, snapshot: RepoSnapshot, pack: RulePack): JudgeViewItem[] {
  const related = (q: JudgeQuestionId): string[] => pack.rules.filter((r) => r.judgeView === q).map((r) => r.id);
  const findingFor = (ruleId: string): Finding | undefined => findings.find((f) => f.ruleId === ruleId);
  const readmePath = facts.readmePath;

  // ---- find-demo ----
  const demoLinks = facts.demoLinks.filter((l) => l.kind === 'video' || l.kind === 'live-demo');
  const prominent = demoLinks.find((l) => {
    if (typeof l.foundIn !== 'object') return false;
    const line = l.foundIn.line ?? Infinity;
    if (line <= 40) return true;
    const heading = [...facts.readmeSections].reverse().find((s) => s.level > 0 && s.startLine <= line)?.heading ?? '';
    return /demo/i.test(heading);
  });
  let findDemo: { answer: JudgeAnswer; detail: string };
  if (prominent && typeof prominent.foundIn === 'object') {
    findDemo = { answer: 'yes', detail: `A ${prominent.kind === 'video' ? 'video' : 'live demo'} link (${prominent.host}) sits in ${prominent.foundIn.path} line ${prominent.foundIn.line ?? '?'}. Links are not opened or verified here.` };
  } else if (demoLinks.length > 0 || facts.demoLinks.length > 0) {
    const l = (demoLinks[0] ?? facts.demoLinks[0]) as (typeof facts.demoLinks)[number];
    findDemo = { answer: 'partly', detail: `A ${l.kind} link (${l.host}) exists, but it is not near the top of the README or under a demo heading. Move it to the first screen.` };
  } else {
    findDemo = { answer: 'no', detail: 'No video or live-demo link was found in the README or the repository homepage field.' };
  }

  // ---- run-it ----
  const setupRule = pack.rules.find((r) => r.analyzerId === 'setup');
  const setupFinding = setupRule ? findingFor(setupRule.id) : undefined;
  const readmeCmds = facts.runCommands.filter((c) => c.source === 'readme');
  const setupPass = setupFinding ? setupFinding.status === 'pass' : readmeCmds.length > 0;
  const setupWarn = setupFinding?.status === 'warn';
  let runIt: { answer: JudgeAnswer; detail: string };
  if (setupPass && facts.entryPoints.length > 0) {
    const first = readmeCmds[0] ?? facts.runCommands[0];
    runIt = { answer: 'yes', detail: `${readmePath ?? 'The README'} shows how to run it${first ? ` (for example "${first.command}")` : ''}, and the entry point is ${(facts.entryPoints[0] as (typeof facts.entryPoints)[number]).path}.` };
  } else if (facts.runCommands.length > 0 || setupWarn || setupPass) {
    runIt = { answer: 'partly', detail: setupPass ? 'The README has setup steps, but no entry point could be identified.' : 'Run commands exist (package scripts, Makefile, ...) but the README does not walk a judge through them.' };
  } else {
    runIt = { answer: 'no', detail: 'No setup or run instructions were found, so a judge would have to guess how to start the project.' };
  }

  // ---- understand-problem ----
  const problemSection = facts.readmeSections.find((s) => s.level > 0 && PROBLEM_HEADING_RE.test(s.heading) && countWords(s.body) >= 30);
  const hasDescription = (snapshot.description ?? '').trim() !== '';
  let understand: { answer: JudgeAnswer; detail: string };
  const desc = (snapshot.description ?? '').trim().replace(/[.!?]+$/, '');
  if (introWords(facts.readmeSections) >= 30) {
    understand = { answer: 'yes', detail: `The opening of ${readmePath ?? 'the README'} explains the project in ${introWords(facts.readmeSections)} words.` };
  } else if (problemSection) {
    understand = { answer: 'yes', detail: `The "${problemSection.heading}" section of ${readmePath ?? 'the README'} explains the problem.` };
  } else if (hasDescription) {
    understand = { answer: 'partly', detail: `Only the one-line repository description states it ("${desc.slice(0, 100)}"). Open the README with a short paragraph on the problem too.` };
  } else if (readmePath) {
    understand = { answer: 'partly', detail: `${readmePath} exists but has no clear problem statement. Open it with one paragraph on the problem and your solution.` };
  } else {
    understand = { answer: 'no', detail: 'There is no README and no repository description, so the problem is not stated anywhere.' };
  }

  // ---- see-disclosures ----
  const discIds = related('see-disclosures');
  const discFindings = discIds.map(findingFor).filter((f): f is Finding => f !== undefined);
  let see: { answer: JudgeAnswer; detail: string };
  if (discFindings.length === 0) {
    see = { answer: 'partly', detail: 'This rule pack has no disclosure rules to check. Read the official rules for what must be disclosed.' };
  } else if (discFindings.some((f) => f.status === 'fail')) {
    const bad = discFindings.filter((f) => f.status === 'fail').map((f) => f.title);
    see = { answer: 'no', detail: `Missing: ${bad.join('; ')}.` };
  } else if (discFindings.every((f) => f.status === 'pass')) {
    see = { answer: 'yes', detail: `All ${discFindings.length} disclosure checks pass.` };
  } else {
    const weak = discFindings.filter((f) => f.status !== 'pass').map((f) => f.title);
    see = { answer: 'partly', detail: `Nothing is missing outright, but check: ${weak.join('; ')}.` };
  }

  return [
    { id: 'find-demo', question: 'Can a judge find a demo in under 2 minutes?', ...findDemo, relatedRuleIds: related('find-demo') },
    { id: 'run-it', question: 'Can a judge run it from the README?', ...runIt, relatedRuleIds: related('run-it') },
    { id: 'understand-problem', question: 'Can a judge understand the problem it solves?', ...understand, relatedRuleIds: related('understand-problem') },
    { id: 'see-disclosures', question: 'Can a judge see the required disclosures?', ...see, relatedRuleIds: discIds },
  ];
}
