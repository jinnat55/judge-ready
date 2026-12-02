import { describe, expect, it } from 'vitest';
import type { TreeEntry } from '../types';
import { isTestOrFixturePath, isTextPath, selectKeyFiles } from './selectKeyFiles';

const blob = (path: string, size = 100): TreeEntry => ({ path, type: 'blob', size });

describe('selectKeyFiles', () => {
  const tree: TreeEntry[] = [
    blob('src/components/Button.tsx'),
    blob('node_modules/react/index.js'),
    blob('package-lock.json'),
    blob('logo.png'),
    blob('src/api/client.ts'),
    blob('README.md'),
    blob('LICENSE'),
    blob('package.json'),
    blob('.env.example'),
    blob('CLAUDE.md'),
    blob('index.html'),
    blob('src/main.tsx'),
    blob('src/huge.ts', 999_999),
    blob('src/api/client.test.ts'),
    { path: 'src', type: 'tree' },
  ];

  it.skip('orders by tier and excludes ineligible files', () => {
    const { paths, truncated } = selectKeyFiles(tree, { max: 25, maxBytes: 200_000 });
    expect(paths).toEqual([
      'README.md', 'LICENSE', 'package.json', '.env.example', 'CLAUDE.md',
      'index.html', 'src/main.tsx', 'src/api/client.ts', 'src/components/Button.tsx', 'src/api/client.test.ts',
    ]);
    expect(truncated).toBe(false);
  });

  it.skip('respects max and reports truncation', () => {
    const { paths, truncated } = selectKeyFiles(tree, { max: 3, maxBytes: 200_000 });
    expect(paths).toEqual(['README.md', 'LICENSE', 'package.json']);
    expect(truncated).toBe(true);
  });

  it.skip('finds monorepo manifests', () => {
    const { paths } = selectKeyFiles([blob('apps/web/package.json'), blob('packages/ui/package.json'), blob('deep/a/b/package.json')], { max: 25, maxBytes: 200_000 });
    expect(paths).toContain('apps/web/package.json');
    expect(paths).toContain('packages/ui/package.json');
    expect(paths).not.toContain('deep/a/b/package.json');
  });
});

describe('path helpers', () => {
  it.skip('isTextPath', () => {
    expect(isTextPath('src/a.ts')).toBe(true);
    expect(isTextPath('Dockerfile')).toBe(true);
    expect(isTextPath('img/a.png')).toBe(false);
    expect(isTextPath('node_modules/x/a.js')).toBe(false);
    expect(isTextPath('dist/a.min.js')).toBe(false);
  });
  it.skip('isTestOrFixturePath', () => {
    expect(isTestOrFixturePath('src/core/fixtures/sample.json')).toBe(true);
    expect(isTestOrFixturePath('src/a.test.ts')).toBe(true);
    expect(isTestOrFixturePath('examples/demo.py')).toBe(true);
    expect(isTestOrFixturePath('src/api.ts')).toBe(false);
  });
});
