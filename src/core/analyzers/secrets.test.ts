import { describe, expect, it } from 'vitest';
import { checkSecrets, extractSecretFindings, maskSecret, scanTextForSecrets } from './secrets';
import { makeCtx, makeRule, makeSnapshot } from '../testing/makeSnapshot';

// Fake values are assembled at runtime so this file itself never contains a token-shaped literal.
const FAKE_AWS = 'AKIA' + 'Z'.repeat(16);
const FAKE_GH = 'ghp' + '_' + 'a1B2'.repeat(9);
const FAKE_GENERIC = 'q7Rk2LmZ9vX4pT8wB3nC6yH1';

describe('maskSecret (contract)', () => {
  it.skip('reveals at most 4 chars', () => {
    expect(maskSecret('AKIAABCDEFGHIJKLMNOP')).toBe('AKIA•••••••• (20 chars)');
    expect(maskSecret('short')).toBe('•••••');
    expect(maskSecret('12345678')).toBe('••••••••');
  });
});

describe('scanTextForSecrets', () => {
  it.skip('finds AWS, GitHub and generic assignments with line numbers, masked', () => {
    const text = `const a = "${FAKE_AWS}";\n// ok\ntoken = "${FAKE_GH}"\nAPI_KEY = "${FAKE_GENERIC}"\n`;
    const f = scanTextForSecrets('src/config.js', text);
    expect(f.map((x) => [x.patternId, x.line])).toEqual([['aws-access-key-id', 1], ['github-token', 3], ['generic-assignment', 4]]);
    const json = JSON.stringify(f);
    expect(json).not.toContain(FAKE_AWS);
    expect(json).not.toContain(FAKE_GH);
    expect(json).not.toContain(FAKE_GENERIC);
  });
  it.skip('ignores placeholders', () => {
    expect(scanTextForSecrets('a.py', 'API_KEY = "your_api_key_here_123456"\npassword = "xxxxxxxxxxxxxxxxxx"')).toEqual([]);
  });
  it.skip('flags test/fixture paths', () => {
    expect(scanTextForSecrets('tests/fixtures/a.js', `k = "${FAKE_AWS}"`)[0]!.inTestOrFixture).toBe(true);
  });
});

describe('extractSecretFindings / checkSecrets', () => {
  it.skip('reports committed .env from the tree but not .env.example', () => {
    const snap = makeSnapshot({ '.env.example': 'KEY=' }, { tree: [{ path: '.env', type: 'blob', size: 10 }, { path: '.env.example', type: 'blob', size: 4 }] });
    expect(extractSecretFindings(snap).map((f) => f.patternId)).toEqual(['committed-env-file']);
  });
  const rule = makeRule('secrets');
  it.skip('fail on a high finding outside tests; evidence snippet is the masked value only', () => {
    const out = checkSecrets(makeCtx(makeSnapshot({}), { secretsFindings: [{ patternId: 'aws-access-key-id', label: 'AWS access key ID', path: 'src/a.js', line: 3, maskedValue: 'AKIA•••••••• (20 chars)', severity: 'high', inTestOrFixture: false }], coverage: { filesScanned: 5, textFilesInTree: 9 } }, rule));
    expect(out.status).toBe('fail');
    expect(out.evidence[0]!.snippet).toBe('AKIA•••••••• (20 chars)');
    expect(out.message).toMatch(/Scanned 5 of 9 text files/);
  });
  it.skip('warn when only in tests', () => {
    const out = checkSecrets(makeCtx(makeSnapshot({}), { secretsFindings: [{ patternId: 'aws-access-key-id', label: 'x', path: 'tests/a.js', line: 1, maskedValue: 'AKIA••••••••', severity: 'high', inTestOrFixture: true }] }, rule));
    expect(out.status).toBe('warn');
  });
  it.skip('pass with honest caveat', () => {
    const out = checkSecrets(makeCtx(makeSnapshot({}), { coverage: { filesScanned: 3, textFilesInTree: 3 } }, rule));
    expect(out.status).toBe('pass');
    expect(out.message).toMatch(/can miss secrets/);
  });
});
