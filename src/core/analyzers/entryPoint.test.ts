import { describe, expect, it } from 'vitest';
import { checkEntryPoint, extractEntryPoints } from './entryPoint';
import { makeCtx, makeRule, makeSnapshot } from '../testing/makeSnapshot';

describe('extractEntryPoints', () => {
  it.skip('follows index.html script src (high), then index.html', () => {
    const snap = makeSnapshot({ 'index.html': '<script type="module" src="/src/main.tsx"></script>', 'src/main.tsx': '' });
    expect(extractEntryPoints(snap).map((e) => [e.path, e.kind, e.confidence])).toEqual([
      ['src/main.tsx', 'js-main', 'high'], ['index.html', 'html', 'high'],
    ]);
  });
  it.skip('python __main__ guard is high; bare main.py is medium', () => {
    const snap = makeSnapshot({ 'app.py': 'if __name__ == "__main__":\n  app.run()', 'main.py': 'print(1)' });
    expect(extractEntryPoints(snap).map((e) => [e.path, e.confidence])).toEqual([['app.py', 'high'], ['main.py', 'medium']]);
  });
  it.skip('package.json start script target', () => {
    const snap = makeSnapshot({ 'package.json': '{"scripts":{"start":"node server/index.js"}}', 'server/index.js': '' });
    expect(extractEntryPoints(snap)[0]).toMatchObject({ path: 'server/index.js', kind: 'package-script', confidence: 'high' });
  });
});

describe('checkEntryPoint', () => {
  it.skip('unknown when none', () => expect(checkEntryPoint(makeCtx(makeSnapshot({}), {}, makeRule('entryPoint'))).status).toBe('unknown'));
});
