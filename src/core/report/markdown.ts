import type { CheckReport, Evidence, Finding, FindingStatus, Severity } from '../types';
import { PRODUCT_LIMITATIONS } from '../config';
import { qaToMarkdown, type QaItem } from '../qa/generateQa';
import { CUSTOM_PACK_ID, CUSTOM_PACK_LABEL } from '../../rules/customPack';

/** Exact sentence required wherever AI-use results appear in an export. */
export const AI_SIGNAL_SENTENCE = 'No AI signal found does not prove that no AI was used.';
export const DEMO_BANNER_TEXT = 'DEMO DATA - NOT A LIVE REPOSITORY SCAN';

const STATUS_WORD: Readonly<Record<FindingStatus, string>> = { pass: 'PASS', warn: 'WARNING', fail: 'FAIL', unknown: 'UNKNOWN' };
const STATUS_ORDER: Readonly<Record<FindingStatus, number>> = { fail: 0, warn: 1, unknown: 2, pass: 3 };
const SEVERITY_ORDER: readonly Severity[] = ['blocker', 'warning', 'info'];
const VERDICT_WORD = { ready: 'Ready', almost: 'Almost ready', 'not-ready': 'Not ready' } as const;
const ANSWER_WORD = { yes: 'Yes', partly: 'Partly', no: 'No' } as const;

export interface ReportOptions {
  /** Q&A prep questions (feature "Judge Q&A prep"). */
  qa: readonly QaItem[];
  /** YYYY-MM-DD. Passed in so the builder stays pure. */
  generatedOn: string;
}

const oneLine = (s: string): string => s.replace(/\s+/g, ' ').trim();
const isCustom = (r: CheckReport): boolean => r.input.packId === CUSTOM_PACK_ID;
const isSample = (r: CheckReport): boolean => r.snapshot.source === 'fixture';

/** Count of findings that need attention: fail, warn or unknown (unknown is never a pass). */
export function attentionCount(findings: readonly Finding[]): number {
  return findings.filter((f) => f.status !== 'pass').length;
}

function evidenceLine(e: Evidence): string {
  const where = e.path ? `${e.path}${e.line ? `:${e.line}` : ''}` : '';
  const label = oneLine(e.label);
  return where && !label.includes(where) ? `${where} (${label})` : label || where;
}

function packLabel(r: CheckReport): string {
  return isCustom(r) ? `${r.pack.name} - ${CUSTOM_PACK_LABEL}` : r.pack.name;
}

/** One plain-text line for chat or a submission form. No badge images, no links. */
export function buildSummaryLine(report: CheckReport, generatedOn: string): string {
  const packText = isCustom(report) ? `${report.pack.name}, custom pack, not verified` : `${report.pack.name} pack`;
  const n = attentionCount(report.findings);
  return (
    `${isSample(report) ? 'DEMO DATA: ' : ''}Checked with Judge-Ready (${packText}): readiness snapshot ${report.scorecard.readinessScore}/100, ` +
    `${n} of ${report.findings.length} checks need attention, ${generatedOn}. Heuristic; not an eligibility guarantee.`
  );
}

/** Pure Markdown export of everything on the Results screen. Secrets are already masked in the report data; snippets are not copied. */
export function buildMarkdownReport(report: CheckReport, opts: ReportOptions): string {
  const { snapshot, pack, scorecard, facts } = report;
  const repo = `${snapshot.repo.owner}/${snapshot.repo.repo}`;
  const L: string[] = [];
  L.push(`# Judge-Ready report: ${repo}`, '');
  if (isSample(report)) L.push(`> **${DEMO_BANNER_TEXT}.** This report uses a bundled, fictional repository.`, '');
  L.push(`- Repository: ${isSample(report) ? `${repo} (bundled sample)` : `https://github.com/${repo}`}`);
  L.push(`- Commit: \`${snapshot.sha}\``);
  L.push(`- Rule pack: ${packLabel(report)} (version ${pack.version})`);
  L.push(`- Rules checked: ${pack.verifiedAt ?? 'date not recorded'}`);
  L.push(`- Scanned: ${snapshot.fetchedAt}`, '');

  L.push('## Repository readiness snapshot', '');
  L.push(
    `**${scorecard.readinessScore}/100 (${VERDICT_WORD[scorecard.verdict]})**. This is a snapshot of selected repository-level checks at one commit. ` +
      'It is not a prediction of how judges will score the project.',
    '',
  );
  L.push(
    `Findings: ${scorecard.counts.pass} pass, ${scorecard.counts.warn} warning, ${scorecard.counts.fail} fail, ${scorecard.counts.unknown} unknown. ` +
      'Blockers weigh 3, warnings 1; info rules and unknown checks are not scored, and an unknown is never counted as a pass.',
    '',
  );
  for (const c of scorecard.caveats) L.push(`- ${oneLine(c)}`);
  if (scorecard.caveats.length) L.push('');

  L.push("## The judge's first 2 minutes", '');
  for (const j of scorecard.judgeView) L.push(`- **${ANSWER_WORD[j.answer]}**: ${j.question} ${oneLine(j.detail)}`);
  L.push('');

  if (scorecard.topFixes.length > 0) {
    L.push('## Top fixes', '');
    scorecard.topFixes.forEach((f, i) => L.push(`${i + 1}. **${f.title}** (\`${f.ruleId}\`, ${f.severity}): ${oneLine(f.fixHint)}`));
    L.push('');
  }

  L.push('## Findings', '');
  for (const sev of SEVERITY_ORDER) {
    const group = report.findings.filter((f) => f.severity === sev).sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]);
    if (group.length === 0) continue;
    L.push(`### ${sev === 'blocker' ? 'Blockers' : sev === 'warning' ? 'Warnings' : 'Info'}`, '');
    for (const f of group) {
      L.push(`#### ${STATUS_WORD[f.status]}: ${f.title}`, '');
      L.push(`- Rule id: \`${f.ruleId}\``);
      L.push(`- Status: ${STATUS_WORD[f.status]}`);
      L.push(`- Reason: ${oneLine(f.message)}`);
      L.push(`- Evidence: ${f.evidence.length ? f.evidence.map(evidenceLine).join('; ') : `none found. Looked in: ${f.lookedIn.length ? f.lookedIn.join('; ') : 'n/a'}`}`);
      L.push(`- Fix: ${f.status === 'pass' ? 'nothing needed' : oneLine(f.fixHint)}`);
      L.push(`- Source of the requirement: ${oneLine(f.sourceNote)}`, '');
    }
  }

  L.push('## AI signals', '');
  if (facts.aiSignals.length === 0) L.push('No visible AI-use signals were found in commits, config files or the README.', '');
  else {
    for (const s of facts.aiSignals) L.push(`- ${s.tool} (${s.kind}): ${oneLine(s.evidence)}${s.path ? ` [${s.path}]` : ''}`);
    L.push('');
  }
  L.push(AI_SIGNAL_SENTENCE, 'A signal also does not prove who wrote the code.', '');

  L.push('## Disclosure draft', '', 'Built only from what was found. Every [[FILL IN: ...]] marks something Judge-Ready could not know.', '');
  L.push('~~~~markdown', report.disclosure.markdown.trimEnd(), '~~~~', '');

  L.push(qaToMarkdown(opts.qa).trimEnd(), '');

  L.push('## Limitations', '');
  for (const l of PRODUCT_LIMITATIONS) L.push(`- ${l}`);
  if (isCustom(report)) L.push(`- This report used a custom pack. ${CUSTOM_PACK_LABEL}.`);
  L.push('', '---', `Generated by Judge-Ready on ${opts.generatedOn}; heuristic checks.`, '');
  return L.join('\n');
}

/** Safe file name for the download, e.g. judge-ready-owner-repo-abc1234.md */
export function reportFileName(report: CheckReport): string {
  const base = `${report.snapshot.repo.owner}-${report.snapshot.repo.repo}`.toLowerCase().replace(/[^a-z0-9._-]+/g, '-');
  return `judge-ready-${base}-${report.snapshot.sha.slice(0, 7)}.md`;
}
