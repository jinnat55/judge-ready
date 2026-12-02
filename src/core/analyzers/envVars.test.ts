import { describe, expect, it } from 'vitest';
import { checkEnvVars, extractEnvVars } from './envVars';
import { makeCtx, makeRule, makeSnapshot } from '../testing/makeSnapshot';

describe('extractEnvVars', () => {
  it.skip('finds JS/Python reads, ignores built-ins, tracks documentation', () => {
    const snap = makeSnapshot({
      'src/a.ts': 'const k = import.meta.env.VITE_MAP_KEY;\nif (import.meta.env.DEV) {}\nprocess.env["DB_URL"]',
      'app.py': 'import os\nos.environ.get("OPENAI_API_KEY")\nos.getenv("PORT")',
      '.env.example': 'VITE_MAP_KEY=\n',
      'README.md': 'Set DB_URL first.',
    });
    const vars = extractEnvVars(snap, 'README.md');
    expect(vars.map((v) => [v.name, v.documentedIn, v.looksSecret])).toEqual([
      ['DB_URL', ['README.md'], false],
      ['OPENAI_API_KEY', [], true],
      ['VITE_MAP_KEY', ['.env.example'], true],
    ]);
    expect(vars[1]!.refs[0]).toMatchObject({ path: 'app.py', line: 2 });
  });
});

describe('checkEnvVars', () => {
  const rule = makeRule('envVars');
  it.skip('pass with none', () => expect(checkEnvVars(makeCtx(makeSnapshot({}), {}, rule)).status).toBe('pass'));
  it.skip('warn when undocumented, never fail', () => {
    const out = checkEnvVars(makeCtx(makeSnapshot({}), { envVars: [{ name: 'X_KEY', refs: [{ path: 'a.ts', line: 1 }], documentedIn: [], looksSecret: true }] }, rule));
    expect(out.status).toBe('warn');
    expect(out.message).toContain('X_KEY');
  });
});
