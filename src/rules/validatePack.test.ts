import { describe, expect, it } from 'vitest';
import genericDevpost from './packs/generic-devpost.json';
import launchpad from './packs/launchpad-hacks.json';
import { ANALYZER_IDS, MAX_PACK_RULES, validatePackObject, validatePackText } from './validatePack';
import { CUSTOM_PACK_ID, setCustomPack } from './customPack';
import { getPack } from './index';
import { runCheck } from '../core/pipeline';

const clone = (): Record<string, unknown> => JSON.parse(JSON.stringify(genericDevpost)) as Record<string, unknown>;
type R = Record<string, unknown>;
const rulesOf = (p: R): R[] => p['rules'] as R[];
const errorsOf = (p: unknown): string[] => {
  const r = validatePackObject(p);
  return r.ok ? [] : r.errors;
};

describe('validatePack', () => {
  it('accepts both bundled packs and a JSON text round trip', () => {
    expect(validatePackObject(genericDevpost).ok).toBe(true);
    expect(validatePackObject(launchpad).ok).toBe(true);
    const r = validatePackText(JSON.stringify(genericDevpost));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.pack.rules.length).toBe(genericDevpost.rules.length);
  });

  it('lists the registry analyzer ids', () => {
    expect(ANALYZER_IDS).toContain('secrets');
    expect(ANALYZER_IDS).toHaveLength(15);
  });

  it('reports invalid JSON and empty input', () => {
    const bad = validatePackText('{ nope');
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.errors[0]).toMatch(/^\$: not valid JSON/);
    expect(validatePackText('   ').ok).toBe(false);
    expect(errorsOf([])[0]).toMatch(/must be a JSON object/);
  });

  it('rejects oversize input before parsing', () => {
    const big = JSON.stringify({ pad: 'x'.repeat(201 * 1024) });
    const r = validatePackText(big);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatch(/larger than 200 KB/);
  });

  it('rejects more than 60 rules', () => {
    const p = clone();
    const base = rulesOf(p)[0] as R;
    p['rules'] = Array.from({ length: MAX_PACK_RULES + 1 }, (_, i) => ({ ...base, id: `rule-${i}` }));
    expect(errorsOf(p).join('\n')).toMatch(/limit is 60/);
  });

  it('reports missing top-level fields with paths', () => {
    const p = clone();
    delete p['name'];
    p['version'] = '';
    delete p['event'];
    expect(errorsOf(p)).toEqual(expect.arrayContaining(['$.name: must be a non-empty string.', '$.version: must be a non-empty string.', '$.event: must be an object.']));
  });

  it('checks unique ids, kebab-case, severity, analyzerId and non-empty text with rule paths', () => {
    const p = clone();
    const rules = rulesOf(p);
    rules[1] = { ...(rules[1] as R), id: (rules[0] as R)['id'] };
    rules[2] = { ...(rules[2] as R), severity: 'critical' };
    rules[3] = { ...(rules[3] as R), analyzerId: 'magic' };
    rules[4] = { ...(rules[4] as R), title: '  ' };
    rules[5] = { ...(rules[5] as R), id: 'Not Kebab' };
    const errs = errorsOf(p);
    expect(errs.some((e) => e.startsWith('$.rules[1].id:') && /unique/.test(e))).toBe(true);
    expect(errs.some((e) => e.startsWith('$.rules[2].severity:') && /blocker, warning, info/.test(e))).toBe(true);
    expect(errs.some((e) => e.startsWith('$.rules[3].analyzerId:') && e.includes('secrets'))).toBe(true);
    expect(errs).toContain('$.rules[4].title: must be a non-empty string.');
    expect(errs.some((e) => e.startsWith('$.rules[5].id:') && /kebab-case/.test(e))).toBe(true);
  });

  it('requires sourceNote', () => {
    const p = clone();
    delete (rulesOf(p)[0] as R)['sourceNote'];
    expect(errorsOf(p)[0]).toMatch(/^\$\.rules\[0\]\.sourceNote: required/);
  });

  it('checks params types', () => {
    const p = clone();
    (rulesOf(p)[0] as R)['params'] = { ok: 1, nested: { a: 1 }, list: [1, 'a'], bad: [{}] };
    const errs = errorsOf(p);
    expect(errs.some((e) => e.startsWith('$.rules[0].params.nested'))).toBe(true);
    expect(errs.some((e) => e.startsWith('$.rules[0].params.bad'))).toBe(true);
    expect(errs.some((e) => e.startsWith('$.rules[0].params.ok') || e.startsWith('$.rules[0].params.list'))).toBe(false);
    (rulesOf(p)[0] as R)['params'] = 'x';
    expect(errorsOf(p)[0]).toBe('$.rules[0].params: must be an object.');
  });

  it('checks event dates and url', () => {
    const p = clone();
    p['event'] = { ...(p['event'] as R), startsAt: 'next week', endsAt: '2026-12-01', url: 'javascript:alert(1)' };
    const errs = errorsOf(p);
    expect(errs.some((e) => e.startsWith('$.event.startsAt'))).toBe(true);
    expect(errs.some((e) => e.startsWith('$.event.url'))).toBe(true);
    p['event'] = { ...(p['event'] as R), startsAt: '2026-12-05', endsAt: '2026-12-01', url: null };
    expect(errorsOf(p).join('\n')).toMatch(/endsAt: must not be before/);
    p['event'] = { ...(p['event'] as R), startsAt: '2026-12-01T10:00:00Z', endsAt: null };
    expect(errorsOf(p)).toEqual([]);
  });

  it('is prototype-pollution safe: __proto__, constructor and prototype keys are dropped', () => {
    const text = JSON.stringify(genericDevpost).replace(
      '"id":"generic-devpost"',
      '"id":"generic-devpost","__proto__":{"polluted":true},"constructor":{"prototype":{"polluted2":true}}',
    );
    expect(text).toContain('__proto__');
    const r = validatePackText(text);
    expect(r.ok).toBe(true);
    expect(({} as R)['polluted']).toBeUndefined();
    expect(({} as R)['polluted2']).toBeUndefined();
    if (r.ok) {
      expect(Object.prototype.hasOwnProperty.call(r.pack, '__proto__')).toBe(false);
      expect(Object.prototype.hasOwnProperty.call(r.pack, 'constructor')).toBe(false);
    }
    const nested = clone();
    (rulesOf(nested)[0] as R)['params'] = JSON.parse('{"__proto__":{"x":1},"minWords":5}') as R;
    const n = validatePackObject(nested);
    expect(n.ok).toBe(true);
    if (n.ok) expect(Object.keys(n.pack.rules[0]?.params ?? {})).toEqual(['minWords']);
  });
});

describe('custom pack in the pipeline', () => {
  it('getPack resolves the in-memory custom pack and scans a sample with it', async () => {
    setCustomPack(null);
    expect(() => getPack(CUSTOM_PACK_ID)).toThrow(/No custom rule pack/);
    const v = validatePackObject(genericDevpost);
    if (!v.ok) throw new Error('fixture pack invalid');
    setCustomPack({ ...v.pack, name: 'My pack' });
    const report = await runCheck({ kind: 'fixture', fixtureId: 'sample-weak', packId: CUSTOM_PACK_ID }, { fixtureDelayMs: 0 });
    expect(report.pack.name).toBe('My pack');
    expect(report.findings.length).toBe(genericDevpost.rules.length);
    setCustomPack(null);
  });
});
