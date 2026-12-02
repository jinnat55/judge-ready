import { describe, expect, it } from 'vitest';
import { checkThirdParty, extractDependencies } from './thirdParty';
import { makeCtx, makeRule, makeSnapshot } from '../testing/makeSnapshot';
import type { Dependency } from '../types';

describe('extractDependencies', () => {
  it.skip('parses package.json (runtime + dev)', () => {
    const deps = extractDependencies(makeSnapshot({ 'package.json': JSON.stringify({ dependencies: { react: '^18.3.1', '@google/genai': '1.0.0' }, devDependencies: { vite: '^6' } }) }));
    expect(deps).toEqual([
      { ecosystem: 'npm', name: 'react', version: '^18.3.1', dev: false, manifestPath: 'package.json' },
      { ecosystem: 'npm', name: '@google/genai', version: '1.0.0', dev: false, manifestPath: 'package.json' },
      { ecosystem: 'npm', name: 'vite', version: '^6', dev: true, manifestPath: 'package.json' },
    ]);
  });
  it.skip('parses requirements.txt with normalisation and skips options/comments', () => {
    const deps = extractDependencies(makeSnapshot({ 'requirements.txt': '# comment\nFlask==3.0.3\nPython_Dotenv>=1.0 ; python_version>"3.8"\n-r other.txt\nopenai\nrequests[socks]~=2.31\n' }));
    expect(deps.map((d) => [d.name, d.version])).toEqual([['flask', '==3.0.3'], ['python-dotenv', '>=1.0'], ['openai', null], ['requests', '~=2.31']]);
  });
  it.skip('parses pyproject (PEP 621 + poetry)', () => {
    const toml = '[project]\nname="x"\ndependencies = [\n  "fastapi>=0.110",\n  "uvicorn",\n]\n[project.optional-dependencies]\ndev = ["pytest"]\n[tool.poetry.dependencies]\npython = "^3.11"\npandas = "^2.0"\n';
    const deps = extractDependencies(makeSnapshot({ 'pyproject.toml': toml }));
    expect(deps.map((d) => [d.name, d.dev])).toEqual([['fastapi', false], ['uvicorn', false], ['pytest', true], ['pandas', false]]);
  });
  it.skip('never throws on malformed manifests', () => {
    expect(extractDependencies(makeSnapshot({ 'package.json': '{oops' }))).toEqual([]);
  });
});

describe('checkThirdParty', () => {
  const rule = makeRule('thirdParty', { includeDev: false, passRatio: 0.8 });
  const dep = (name: string, dev = false): Dependency => ({ ecosystem: 'npm', name, version: null, dev, manifestPath: 'package.json' });
  it.skip('unknown without manifests', () => {
    expect(checkThirdParty(makeCtx(makeSnapshot({ 'README.md': '# x' }), { readmePath: 'README.md' }, rule)).status).toBe('unknown');
  });
  it.skip('pass when >= 80% mentioned (scoped name may be mentioned without scope)', () => {
    const snap = makeSnapshot({ 'README.md': 'Built with react, leaflet, genai and zod.', 'package.json': '{}' });
    expect(checkThirdParty(makeCtx(snap, { readmePath: 'README.md', dependencies: [dep('react'), dep('leaflet'), dep('@google/genai'), dep('zod'), dep('vite', true)] }, rule)).status).toBe('pass');
  });
  it.skip('warn when partially mentioned, evidence lists undisclosed', () => {
    const snap = makeSnapshot({ 'README.md': 'Uses react.', 'package.json': '{}' });
    const out = checkThirdParty(makeCtx(snap, { readmePath: 'README.md', dependencies: [dep('react'), dep('zod')] }, rule));
    expect(out.status).toBe('warn');
    expect(out.evidence.map((e) => e.label)).toEqual(['Not mentioned: zod']);
  });
  it.skip('fail when none mentioned (no false match on substrings: "react" must not match "reactive")', () => {
    const snap = makeSnapshot({ 'README.md': 'A reactive app.', 'package.json': '{}' });
    expect(checkThirdParty(makeCtx(snap, { readmePath: 'README.md', dependencies: [dep('react')] }, rule)).status).toBe('fail');
  });
});
