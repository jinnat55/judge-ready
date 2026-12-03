import type { RulePack } from '../core/types';
import { ANALYZERS } from '../core/analyzers/registry';
import { validateRulePack } from '../core/rules/engine';

/** Limits for a user-supplied rule pack. */
export const MAX_PACK_BYTES = 200 * 1024;
export const MAX_PACK_RULES = 60;
export const MAX_PARAM_ARRAY = 50;
const MAX_DEPTH = 12;

export const SEVERITY_VALUES = ['blocker', 'warning', 'info'] as const;
export const JUDGE_VIEW_VALUES = ['find-demo', 'run-it', 'understand-problem', 'see-disclosures'] as const;
/** Registered analyzer ids, generated from the registry (single source of truth; also used by the format doc test). */
export const ANALYZER_IDS: readonly string[] = Object.keys(ANALYZERS);

export type PackValidation = { ok: true; pack: RulePack } | { ok: false; errors: string[] };

const KEBAB_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const ISO_RE = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';
const isIso = (v: unknown): v is string => typeof v === 'string' && ISO_RE.test(v) && Number.isFinite(Date.parse(v));
const isPrimitive = (v: unknown): boolean => typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v));

/** Deep copy that drops prototype-pollution keys (`__proto__`, `constructor`, `prototype`) and caps depth. */
export function sanitizeJson(value: unknown, depth = 0): unknown {
  if (depth > MAX_DEPTH) return null;
  if (Array.isArray(value)) return value.map((v) => sanitizeJson(v, depth + 1));
  if (isObj(value)) {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value)) {
      if (FORBIDDEN_KEYS.has(key)) continue;
      out[key] = sanitizeJson(value[key], depth + 1);
    }
    return out;
  }
  return value;
}

function utf8Length(text: string): number {
  return new TextEncoder().encode(text).length;
}

/** Parse and validate pasted/uploaded pack JSON. Never throws. Errors carry JSON paths like `$.rules[2].severity`. */
export function validatePackText(text: string): PackValidation {
  if (utf8Length(text) > MAX_PACK_BYTES) {
    return { ok: false, errors: [`$: the pack is larger than ${MAX_PACK_BYTES / 1024} KB. Split it or shorten the descriptions.`] };
  }
  if (text.trim() === '') return { ok: false, errors: ['$: paste the pack JSON first (or choose a file).'] };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    return { ok: false, errors: [`$: not valid JSON (${e instanceof Error ? e.message : 'parse error'}).`] };
  }
  return validatePackObject(parsed);
}

/** Validate an already-parsed value. Returns a sanitized copy on success. */
export function validatePackObject(raw: unknown): PackValidation {
  const errors: string[] = [];
  const input = sanitizeJson(raw);
  if (!isObj(input)) return { ok: false, errors: ['$: the pack must be a JSON object.'] };

  for (const k of ['id', 'name', 'version', 'description']) {
    if (!isText(input[k])) errors.push(`$.${k}: must be a non-empty string.`);
  }

  const event = input['event'];
  if (!isObj(event)) errors.push('$.event: must be an object.');
  else {
    if (!isText(event['name'])) errors.push('$.event.name: must be a non-empty string.');
    for (const k of ['url', 'host']) {
      if (event[k] !== null && typeof event[k] !== 'string') errors.push(`$.event.${k}: must be a string or null.`);
    }
    if (typeof event['url'] === 'string' && !/^https?:\/\/\S+$/i.test(event['url'])) errors.push('$.event.url: must start with http:// or https:// (or be null).');
    for (const k of ['startsAt', 'endsAt']) {
      const v = event[k];
      if (v !== null && !isIso(v)) errors.push(`$.event.${k}: must be an ISO date such as "2026-12-01" or "2026-12-01T10:00:00Z", or null.`);
    }
    if (isIso(event['startsAt']) && isIso(event['endsAt']) && Date.parse(event['startsAt']) > Date.parse(event['endsAt'])) {
      errors.push('$.event.endsAt: must not be before startsAt.');
    }
    if (event['studentOnly'] !== null && typeof event['studentOnly'] !== 'boolean') errors.push('$.event.studentOnly: must be true, false or null.');
  }

  const criteria = input['judgingCriteria'];
  if (!Array.isArray(criteria)) errors.push('$.judgingCriteria: must be an array (it may be empty).');
  else {
    criteria.forEach((c, i) => {
      if (!isObj(c)) return void errors.push(`$.judgingCriteria[${i}]: must be an object.`);
      if (!isText(c['id'])) errors.push(`$.judgingCriteria[${i}].id: must be a non-empty string.`);
      if (!isText(c['name'])) errors.push(`$.judgingCriteria[${i}].name: must be a non-empty string.`);
      if (typeof c['weight'] !== 'number' || !Number.isFinite(c['weight']) || c['weight'] < 0) errors.push(`$.judgingCriteria[${i}].weight: must be a number >= 0.`);
    });
  }

  if (input['verifiedAt'] !== null && !isIso(input['verifiedAt'])) errors.push('$.verifiedAt: must be an ISO date or null (null means "not verified").');
  const notes = input['notes'];
  if (notes !== undefined && (!Array.isArray(notes) || notes.some((n) => typeof n !== 'string'))) errors.push('$.notes: must be an array of strings.');

  const rules = input['rules'];
  if (!Array.isArray(rules) || rules.length === 0) errors.push('$.rules: must be a non-empty array.');
  else {
    if (rules.length > MAX_PACK_RULES) errors.push(`$.rules: has ${rules.length} rules; the limit is ${MAX_PACK_RULES}.`);
    const seen = new Map<string, number>();
    rules.forEach((r, i) => {
      const p = `$.rules[${i}]`;
      if (!isObj(r)) return void errors.push(`${p}: must be an object.`);
      if (!isText(r['id'])) errors.push(`${p}.id: must be a non-empty string.`);
      else {
        if (!KEBAB_RE.test(r['id'])) errors.push(`${p}.id: "${r['id']}" must be kebab-case (lowercase letters, digits and hyphens).`);
        const first = seen.get(r['id']);
        if (first !== undefined) errors.push(`${p}.id: "${r['id']}" is already used by $.rules[${first}]; rule ids must be unique.`);
        else seen.set(r['id'], i);
      }
      for (const k of ['title', 'description', 'whyItMatters', 'fixHint']) {
        if (!isText(r[k])) errors.push(`${p}.${k}: must be a non-empty string.`);
      }
      if (!isText(r['sourceNote'])) errors.push(`${p}.sourceNote: required. Say where this requirement comes from (rule text, link or "my own recommendation").`);
      if (typeof r['severity'] !== 'string' || !(SEVERITY_VALUES as readonly string[]).includes(r['severity'])) {
        errors.push(`${p}.severity: ${JSON.stringify(r['severity'] ?? null)} is not one of blocker, warning, info.`);
      }
      if (typeof r['analyzerId'] !== 'string' || !ANALYZER_IDS.includes(r['analyzerId'])) {
        errors.push(`${p}.analyzerId: ${JSON.stringify(r['analyzerId'] ?? null)} is not a known analyzer. Use one of: ${ANALYZER_IDS.join(', ')}.`);
      }
      if (r['judgeView'] !== undefined && !(JUDGE_VIEW_VALUES as readonly string[]).includes(String(r['judgeView']))) {
        errors.push(`${p}.judgeView: ${JSON.stringify(r['judgeView'])} is not one of ${JUDGE_VIEW_VALUES.join(', ')}.`);
      }
      const params = r['params'];
      if (params !== undefined) {
        if (!isObj(params)) errors.push(`${p}.params: must be an object.`);
        else {
          for (const key of Object.keys(params)) {
            const v = params[key];
            const ok = isPrimitive(v) || (Array.isArray(v) && v.length <= MAX_PARAM_ARRAY && v.every(isPrimitive));
            if (!ok) errors.push(`${p}.params.${key}: must be a string, number, boolean or a short array of those.`);
          }
        }
      }
    });
  }

  if (errors.length > 0) return { ok: false, errors };
  try {
    return { ok: true, pack: validateRulePack(input) };
  } catch (e) {
    return { ok: false, errors: [`$: ${e instanceof Error ? e.message : 'invalid pack'}`] };
  }
}
