import { describe, expect, it } from 'vitest';
import { checkSetup, extractRunCommands } from './setup';
import { parseReadmeSections } from './readme';
import { makeCtx, makeRule, makeSnapshot } from '../testing/makeSnapshot';

describe('extractRunCommands', () => {
  it.skip('reads README code blocks then package scripts with the right package manager', () => {
    const readme = '## Setup\n```bash\n$ pnpm install\npnpm dev\n```\n';
    const snap = makeSnapshot({ 'README.md': readme, 'package.json': '{"scripts":{"dev":"vite","build":"vite build","lint":"eslint ."}}', 'pnpm-lock.yaml': '' });
    const cmds = extractRunCommands(snap, parseReadmeSections(readme));
    expect(cmds.map((c) => [c.command, c.source])).toEqual([
      ['pnpm install', 'readme'], ['pnpm dev', 'readme'], ['pnpm run dev', 'package-script'], ['pnpm run build', 'package-script'],
    ]);
  });
  it.skip('renders npm start/test without "run"', () => {
    const snap = makeSnapshot({ 'package.json': '{"scripts":{"start":"node server.js","test":"vitest"}}' });
    expect(extractRunCommands(snap, []).map((c) => c.command)).toEqual(['npm start', 'npm test']);
  });
  it.skip('reads Procfile and Makefile', () => {
    const snap = makeSnapshot({ Procfile: 'web: gunicorn app:app\n', Makefile: 'run:\n\tpython app.py\n' });
    expect(extractRunCommands(snap, []).map((c) => c.command)).toEqual(['make run', 'gunicorn app:app']);
  });
});

describe('checkSetup', () => {
  const rule = makeRule('setup');
  it.skip('pass: setup heading with a command', () => {
    const readme = '# X\n## Getting started\n```\nnpm install\nnpm run dev\n```';
    const sections = parseReadmeSections(readme);
    const out = checkSetup(makeCtx(makeSnapshot({ 'README.md': readme }), { readmePath: 'README.md', readmeSections: sections, runCommands: [{ command: 'npm install', source: 'readme' }] }, rule));
    expect(out.status).toBe('pass');
  });
  it.skip('warn: only package scripts', () => {
    const out = checkSetup(makeCtx(makeSnapshot({ 'README.md': '# X' }), { readmePath: 'README.md', readmeSections: parseReadmeSections('# X'), runCommands: [{ command: 'npm run dev', source: 'package-script', scriptName: 'dev' }] }, rule));
    expect(out.status).toBe('warn');
  });
  it.skip('fail: nothing', () => {
    expect(checkSetup(makeCtx(makeSnapshot({}), {}, rule)).status).toBe('fail');
  });
});
