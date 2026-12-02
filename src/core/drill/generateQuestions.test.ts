import { describe, expect, it } from 'vitest';
import { generateQuestions } from './generateQuestions';
import { emptyFacts } from '../facts/buildFacts';
import { makeSnapshot } from '../testing/makeSnapshot';
import type { RepoFacts } from '../types';

const facts: RepoFacts = {
  ...emptyFacts(),
  entryPoints: [{ path: 'src/main.tsx', kind: 'js-main', confidence: 'high', reason: 'index.html' }],
  framework: { primary: { name: 'React', category: 'frontend', evidence: [{ path: 'package.json' }] }, buildTool: { name: 'Vite', category: 'build-tool', evidence: [] }, all: [] },
  packageManagers: ['npm'],
  dependencies: [
    { ecosystem: 'npm', name: 'leaflet', version: '1', dev: false, manifestPath: 'package.json' },
    { ecosystem: 'npm', name: 'zod', version: '3', dev: false, manifestPath: 'package.json' },
  ],
  envVars: [{ name: 'VITE_MAP_KEY', refs: [{ path: 'src/geo.ts', line: 1 }], documentedIn: ['.env.example'], looksSecret: true }],
  runCommands: [{ command: 'npm run dev', source: 'package-script', scriptName: 'dev' }],
  licenseInfo: { path: 'LICENSE', spdxId: 'MIT', name: 'MIT License', osiApproved: true, source: 'github-api' },
};
const snap = makeSnapshot({ 'src/main.tsx': '', 'src/geo.ts': '', 'src/App.tsx': '', 'src/util.ts': '' });

describe('generateQuestions', () => {
  it.skip('is deterministic per seed and respects invariants', () => {
    const a = generateQuestions(facts, snap, { seed: 42 });
    expect(generateQuestions(facts, snap, { seed: 42 })).toEqual(a);
    expect(a.length).toBeGreaterThanOrEqual(5);
    expect(a.length).toBeLessThanOrEqual(10);
    for (const q of a) {
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options.map((o) => o.toLowerCase())).size).toBe(4);
      expect(q.id.startsWith(`${q.category}:`)).toBe(true);
    }
    const lic = a.find((q) => q.category === 'license')!;
    expect(lic.options[lic.correctIndex]).toBe('MIT');
    const dep = a.find((q) => q.category === 'dependency-purpose' && q.prompt.includes('interactive maps'))!;
    expect(dep.options[dep.correctIndex]).toBe('leaflet');
  });
  it.skip('different seeds may reorder options but keep the same question ids', () => {
    const ids = (s: number) => generateQuestions(facts, snap, { seed: s }).map((q) => q.id).sort();
    expect(ids(1)).toEqual(ids(2));
  });
  it.skip('returns [] for empty facts without throwing', () => {
    expect(generateQuestions(emptyFacts(), makeSnapshot({}))).toEqual([]);
  });
});
