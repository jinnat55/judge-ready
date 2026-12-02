import type { AnalyzerOutcome, Evidence, Finding, JudgeQuestionId, RepoFacts, RepoSnapshot, Rule, RulePack } from '../types';
import { GITHUB_WEB } from '../config';
import { JudgeReadyError } from '../errors';
import { ANALYZERS, isAnalyzerId } from '../analyzers/registry';
import { whereChecked } from '../analyzers/where';

const KEBAB_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SEVERITIES = ['blocker', 'warning', 'info'];
const JUDGE_QUESTIONS: readonly JudgeQuestionId[] = ['find-demo', 'run-it', 'understand-problem', 'see-disclosures'];

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';
const isStrOrNull = (v: unknown): boolean => v === null || typeof v === 'string';

/**
 * Validate an untrusted pack object (bundled JSON or, later, user-pasted JSON). Checks:
 * required string fields; rules non-empty; unique rule ids (kebab-case /^[a-z0-9]+(-[a-z0-9]+)*$/);
 * severity in blocker|warning|info; analyzerId registered (isAnalyzerId); judgeView valid if present.
 * @returns the pack typed as RulePack.
 * @throws JudgeReadyError('invalid-pack') whose message lists EVERY problem found (joined by '; ').
 */
export function validateRulePack(input: unknown): RulePack {
  const problems: string[] = [];
  if (!isObj(input)) throw new JudgeReadyError('invalid-pack', 'Rule pack must be an object.');
  for (const k of ['id', 'name', 'version', 'description']) {
    if (!isStr(input[k])) problems.push(`pack.${k} must be a non-empty string`);
  }
  const event = input['event'];
  if (!isObj(event)) problems.push('pack.event must be an object');
  else {
    if (!isStr(event['name'])) problems.push('pack.event.name must be a non-empty string');
    for (const k of ['url', 'host', 'startsAt', 'endsAt']) {
      if (!isStrOrNull(event[k])) problems.push(`pack.event.${k} must be a string or null`);
    }
    for (const k of ['startsAt', 'endsAt']) {
      const v = event[k];
      if (typeof v === 'string' && !Number.isFinite(Date.parse(v))) problems.push(`pack.event.${k} is not a valid ISO date`);
    }
    if (event['studentOnly'] !== null && typeof event['studentOnly'] !== 'boolean') problems.push('pack.event.studentOnly must be boolean or null');
  }
  const criteria = input['judgingCriteria'];
  if (!Array.isArray(criteria)) problems.push('pack.judgingCriteria must be an array');
  else {
    criteria.forEach((c, i) => {
      if (!isObj(c) || !isStr(c['id']) || !isStr(c['name']) || typeof c['weight'] !== 'number') {
        problems.push(`judgingCriteria[${i}] needs string id, string name and numeric weight`);
      }
    });
  }
  if (!isStrOrNull(input['verifiedAt'])) problems.push('pack.verifiedAt must be a string or null');
  const notes = input['notes'];
  if (notes !== undefined && (!Array.isArray(notes) || notes.some((n) => typeof n !== 'string'))) problems.push('pack.notes must be an array of strings');
  const rules = input['rules'];
  if (!Array.isArray(rules) || rules.length === 0) problems.push('pack.rules must be a non-empty array');
  else {
    const seen = new Set<string>();
    rules.forEach((r, i) => {
      if (!isObj(r)) {
        problems.push(`rules[${i}] must be an object`);
        return;
      }
      const label = typeof r['id'] === 'string' ? `rule "${r['id']}"` : `rules[${i}]`;
      if (!isStr(r['id'])) problems.push(`${label}: id must be a non-empty string`);
      else {
        if (!KEBAB_RE.test(r['id'])) problems.push(`${label}: id must be kebab-case`);
        if (seen.has(r['id'])) problems.push(`${label}: duplicate rule id`);
        seen.add(r['id']);
      }
      for (const k of ['title', 'description', 'whyItMatters', 'sourceNote', 'fixHint']) {
        if (!isStr(r[k])) problems.push(`${label}: ${k} must be a non-empty string`);
      }
      if (typeof r['severity'] !== 'string' || !SEVERITIES.includes(r['severity'])) {
        problems.push(`${label}: severity "${String(r['severity'])}" is not one of blocker|warning|info`);
      }
      if (typeof r['analyzerId'] !== 'string' || !isAnalyzerId(r['analyzerId'])) {
        problems.push(`${label}: unknown analyzerId "${String(r['analyzerId'])}"`);
      }
      if (r['judgeView'] !== undefined && !JUDGE_QUESTIONS.includes(r['judgeView'] as JudgeQuestionId)) {
        problems.push(`${label}: judgeView "${String(r['judgeView'])}" is not valid`);
      }
      if (r['params'] !== undefined && !isObj(r['params'])) problems.push(`${label}: params must be an object`);
    });
  }
  if (problems.length > 0) throw new JudgeReadyError('invalid-pack', `Invalid rule pack: ${problems.join('; ')}`);
  return input as unknown as RulePack;
}

/**
 * Run every rule of the pack, in pack order, against prebuilt facts. A throwing analyzer yields status 'unknown'.
 * Evidence with a path gets a github.com URL pinned to the scanned sha (never for fixtures); snippets are cut to 160 chars.
 */
export function runRules(pack: RulePack, snapshot: RepoSnapshot, facts: RepoFacts): Finding[] {
  return pack.rules.map((rule) => {
    let out: AnalyzerOutcome;
    try {
      out = ANALYZERS[rule.analyzerId]({ snapshot, facts, pack, rule });
    } catch (e) {
      out = { status: 'unknown', message: `This check could not run: ${e instanceof Error ? e.message : String(e)}`, evidence: [] };
    }
    let lookedIn: string[];
    try {
      lookedIn = whereChecked(rule.analyzerId, snapshot, facts);
    } catch {
      lookedIn = [];
    }
    return toFinding(rule, out, snapshot, lookedIn);
  });
}

function toFinding(rule: Rule, out: AnalyzerOutcome, snapshot: RepoSnapshot, lookedIn: string[]): Finding {
  const evidence: Evidence[] = out.evidence.map((e) => {
    const copy: Evidence = { ...e };
    if (copy.snippet !== undefined && copy.snippet.length > 160) copy.snippet = `${copy.snippet.slice(0, 159)}…`;
    if (copy.path && copy.url === undefined && snapshot.source !== 'fixture') {
      const path = copy.path.split('/').map(encodeURIComponent).join('/');
      copy.url = `${GITHUB_WEB}/${snapshot.repo.owner}/${snapshot.repo.repo}/blob/${snapshot.sha}/${path}${copy.line ? `#L${copy.line}` : ''}`;
    }
    if (snapshot.source === 'fixture') delete copy.url;
    return copy;
  });
  return {
    ruleId: rule.id,
    title: rule.title,
    severity: rule.severity,
    status: out.status,
    message: out.message,
    evidence,
    description: rule.description,
    lookedIn,
    fixHint: rule.fixHint,
    whyItMatters: rule.whyItMatters,
    sourceNote: rule.sourceNote,
  };
}
