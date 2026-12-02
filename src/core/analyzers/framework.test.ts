import { describe, expect, it } from 'vitest';
import { checkFramework, extractFramework, extractPackageManagers } from './framework';
import { makeCtx, makeRule, makeSnapshot } from '../testing/makeSnapshot';
import type { Dependency } from '../types';

const dep = (name: string, dev = false, ecosystem: Dependency['ecosystem'] = 'npm'): Dependency => ({ ecosystem, name, version: null, dev, manifestPath: ecosystem === 'npm' ? 'package.json' : 'requirements.txt' });

describe('extractFramework', () => {
  it.skip('Next.js beats React; Vite is build tool', () => {
    const info = extractFramework(makeSnapshot({}), [dep('react'), dep('next'), dep('vite', true)]);
    expect(info.primary?.name).toBe('Next.js');
    expect(info.buildTool?.name).toBe('Vite');
    expect(info.all.map((f) => f.name)).toEqual(['Next.js', 'React', 'Vite']);
  });
  it.skip('Flask from PyPI deps', () => {
    expect(extractFramework(makeSnapshot({}), [dep('flask', false, 'pypi')]).primary?.name).toBe('Flask');
  });
});

describe('extractPackageManagers', () => {
  it.skip('lockfiles, and npm fallback for package.json without lockfile', () => {
    expect(extractPackageManagers(makeSnapshot({ 'pnpm-lock.yaml': '', 'package.json': '{}' }))).toEqual(['pnpm']);
    expect(extractPackageManagers(makeSnapshot({ 'package.json': '{}' }))).toEqual(['npm']);
    expect(extractPackageManagers(makeSnapshot({ 'requirements.txt': '' }))).toEqual(['pip']);
  });
});

describe('checkFramework', () => {
  it.skip('unknown when nothing detected', () => expect(checkFramework(makeCtx(makeSnapshot({}), {}, makeRule('framework'))).status).toBe('unknown'));
});
