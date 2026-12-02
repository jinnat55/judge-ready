import { describe, expect, it } from 'vitest';
import { ANALYZERS } from './registry';
import { buildFacts } from '../facts/buildFacts';
import { runRules } from '../rules/engine';
import { buildScoreCard } from '../scorecard/scorecard';
import { buildDisclosureDraft } from '../disclosure/draft';
import { getPack } from '../../rules';
import { makeSnapshot } from '../testing/makeSnapshot';
import { NO_AI_SIGNAL_DISCLAIMER } from '../config';
import { maskSecret, redactSecrets, redactSnapshot, scanTextForSecrets } from './secrets';
import type { RepoSnapshot } from '../types';

const weird: Record<string, RepoSnapshot> = {
  empty: makeSnapshot({}),
  'malformed manifests': makeSnapshot({ 'package.json': '{oops', 'pyproject.toml': '[[[[ = =', 'requirements.txt': '\u0000\u0001', 'README.md': '```\n# unclosed fence' }),
  'huge readme': makeSnapshot({ 'README.md': `# T\n${'word '.repeat(200_000)}` }),
  'rst readme': makeSnapshot({ 'README.rst': 'Title\n=====\n\nrun `npm install`' }),
  'commits without trailers': makeSnapshot({}, { commits: [{ sha: 'a', message: '', authorName: '', authorEmail: '', authorLogin: null, authorType: 'Unknown', authoredAt: '', committedAt: '', trailers: [] }] }),
  'no-tree files': makeSnapshot({ 'src/a.ts': 'fetch(url)\nprocess.env.A' }, { tree: [] }),
};

describe('analyzers and pipeline stages never throw', () => {
  for (const packId of ['launchpad-hacks', 'generic-devpost']) {
    for (const [name, snap] of Object.entries(weird)) {
      it(`${packId} / ${name}`, () => {
        const pack = getPack(packId);
        const facts = buildFacts(snap, pack);
        const findings = runRules(pack, snap, facts);
        expect(findings).toHaveLength(pack.rules.length);
        expect(findings.some((f) => /could not run/.test(f.message))).toBe(false);
        for (const f of findings) {
          for (const e of f.evidence) expect((e.snippet ?? '').length).toBeLessThanOrEqual(160);
        }
        const sc = buildScoreCard(findings, facts, snap, pack);
        expect(sc.readinessScore).toBeGreaterThanOrEqual(0);
        expect(sc.readinessScore).toBeLessThanOrEqual(100);
        expect(sc.judgeView).toHaveLength(4);
        const draft = buildDisclosureDraft(facts, snap, pack);
        expect(draft.sections).toHaveLength(4);
        for (const ph of draft.placeholders) expect(draft.markdown).toContain(ph.token);
        for (const id of Object.keys(ANALYZERS)) expect(typeof id).toBe('string');
      });
    }
  }

  it('aiSignals messages always end with the disclaimer, in every state', () => {
    const pack = getPack('launchpad-hacks');
    for (const snap of Object.values(weird)) {
      const f = runRules(pack, snap, buildFacts(snap, pack)).find((x) => x.ruleId === 'ai-signals');
      expect(f?.message.endsWith(NO_AI_SIGNAL_DISCLAIMER)).toBe(true);
    }
  });
});

describe('secret handling', () => {
  const FAKE_OPENAI = 'sk-' + 'proj-' + 'Zq9Xw3Lm7Pv2Kd8Rt5Yb1Nc4Hj6Fs0Ga';
  it('masks values and never reveals more than 4 characters', () => {
    for (const v of ['a', '12345678', '123456789', FAKE_OPENAI]) {
      const m = maskSecret(v);
      expect(m.replace(/[•]/g, '').replace(/\(\d+ chars\)/, '').trim().length).toBeLessThanOrEqual(4);
    }
  });
  it('redactSecrets masks provider keys, secret query params and quoted assignments', () => {
    const text = `const k = "${FAKE_OPENAI}";\nfetch("https://x.io/a?api_key=abc123def456&q=1")\nconst PASSWORD = "hunter2hunter2"`;
    const out = redactSecrets(text);
    expect(out).not.toContain(FAKE_OPENAI);
    expect(out).not.toContain('abc123def456');
    expect(out).not.toContain('hunter2hunter2');
    expect(out).toContain('q=1');
  });
  it('detects an OpenAI-style key and a DB URL with password, masked in the result', () => {
    const db = 'postgres://user:' + 'p4ssw0rd99' + '@db.internal.io/app';
    const found = scanTextForSecrets('src/db.ts', `a = "${FAKE_OPENAI}"\nb = "${db}"`);
    expect(found.map((f) => f.patternId).sort()).toEqual(['db-url-with-password', 'openai-key']);
    expect(JSON.stringify(found)).not.toContain('p4ssw0rd99');
    expect(JSON.stringify(found)).not.toContain(FAKE_OPENAI);
  });
  it('redactSnapshot hides committed .env contents and masks commit messages', () => {
    const snap = makeSnapshot({ '.env': 'API_KEY=plainvaluehere12345', 'a.ts': `k = "${FAKE_OPENAI}"` }, {
      commits: [{ sha: 'a', message: `oops ${FAKE_OPENAI}`, authorName: '', authorEmail: '', authorLogin: null, authorType: 'Unknown', authoredAt: '', committedAt: '', trailers: [] }],
    });
    const json = JSON.stringify(redactSnapshot(snap));
    expect(json).not.toContain('plainvaluehere12345');
    expect(json).not.toContain(FAKE_OPENAI);
  });
  it('a secret in source never reaches any finding, fact or draft', () => {
    const snap = makeSnapshot({ 'src/a.ts': `const key = "${FAKE_OPENAI}"; fetch("https://api.x.io/v1?token=zzzzzzzzzzzz")\nprocess.env.FOO` });
    const pack = getPack('launchpad-hacks');
    const facts = buildFacts(snap, pack);
    const blob = JSON.stringify({ facts, findings: runRules(pack, snap, facts), draft: buildDisclosureDraft(facts, snap, pack) });
    expect(blob).not.toContain(FAKE_OPENAI);
    expect(blob).not.toContain('zzzzzzzzzzzz');
  });
});
