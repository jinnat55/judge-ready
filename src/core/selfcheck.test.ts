/// <reference types="node" />
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { runCheck } from './pipeline';
import { generateQuestions } from './drill/generateQuestions';
import { scoreDrill } from './drill/score';
import { NO_AI_SIGNAL_DISCLAIMER } from './config';

/**
 * Dogfooding: the real pipeline (URL mode, fetchSnapshot, every analyzer, drill) runs against THIS repository's working
 * tree, served through a fake GitHub (api + raw). No real network. This is the sandbox stand-in for scanning
 * github.com/jinnat55/judge-ready.
 */
const ROOT = process.cwd();
const SKIP = new Set(['node_modules', 'dist', '.git', 'coverage', '.vite']);

function walk(dir: string, out: Array<{ path: string; size: number }> = []): Array<{ path: string; size: number }> {
  for (const name of readdirSync(dir).sort()) {
    if (SKIP.has(name)) continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else out.push({ path: relative(ROOT, full).split('\\').join('/'), size: st.size });
  }
  return out;
}

function fakeGitHub() {
  const SHA = 'c'.repeat(40);
  const files = walk(ROOT);
  const tree = files.map((f) => ({ path: f.path, type: 'blob', size: f.size }));
  const calls: string[] = [];
  const hdr = { 'x-ratelimit-limit': '60', 'x-ratelimit-remaining': '55', 'x-ratelimit-reset': '1800000000' };
  const fetchImpl = (async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: hdr });
    if (url.startsWith('https://raw.githubusercontent.com/')) {
      const path = decodeURIComponent(url.split(`/${SHA}/`)[1] ?? '');
      try {
        return new Response(readFileSync(join(ROOT, path)));
      } catch {
        return new Response('', { status: 404 });
      }
    }
    if (url.includes('/commits?')) {
      return json([
        { sha: SHA, commit: { message: 'feat: implement\n\nCo-Authored-By: Claude Sonnet <noreply@anthropic.com>', author: { name: 'jinnat55', email: 'x@y.z', date: '2026-12-02T10:00:00Z' }, committer: { date: '2026-12-02T10:00:00Z' } }, author: { login: 'jinnat55', type: 'User' } },
      ]);
    }
    if (url.includes('/git/trees/')) return json({ tree, truncated: false });
    return json({ name: 'judge-ready', owner: { login: 'jinnat55' }, default_branch: 'main', description: 'See your hackathon repo through a judge\'s eyes.', homepage: '', license: { spdx_id: 'MIT' }, topics: [], private: false });
  }) as typeof fetch;
  return { fetchImpl, calls, SHA };
}

describe('self-check: Judge-Ready scanning itself (fake GitHub)', () => {
  it('runs end to end, within the API budget, and never leaks a secret', async () => {
    const gh = fakeGitHub();
    const r = await runCheck({ kind: 'url', url: 'https://github.com/jinnat55/judge-ready', packId: 'launchpad-hacks' }, { fetchImpl: gh.fetchImpl });
    expect(gh.calls.filter((u) => u.startsWith('https://api.github.com/'))).toHaveLength(3);
    expect(gh.calls.filter((u) => u.startsWith('https://raw.githubusercontent.com/')).length).toBeLessThanOrEqual(25);
    expect(r.findings).toHaveLength(r.pack.rules.length);
    expect(r.findings.some((f) => f.status === 'unknown' && /could not run/.test(f.message))).toBe(false);
    // the repository is real, so the facts should recognise it
    expect(r.facts.framework.primary?.name).toBe('React');
    expect(r.facts.framework.buildTool?.name).toBe('Vite');
    expect(r.facts.entryPoints[0]?.path).toBe('src/main.tsx');
    expect(r.facts.licenseInfo.spdxId).toBe('MIT');
    expect(r.facts.aiSignals.some((s) => s.tool === 'claude' && s.kind === 'co-author-trailer')).toBe(true);
    // the product's own source and tests must not contain real secrets or committed .env files
    expect(r.findings.find((f) => f.ruleId === 'no-secrets')?.status).toBe('pass');
    expect(r.findings.find((f) => f.ruleId === 'ai-signals')?.message.endsWith(NO_AI_SIGNAL_DISCLAIMER)).toBe(true);
    // evidence links point at the scanned sha
    const withUrl = r.findings.flatMap((f) => f.evidence).find((e) => e.url);
    expect(withUrl?.url).toContain(`/blob/${gh.SHA}/`);
    // the drill works on the real facts
    const qs = generateQuestions(r.facts, r.snapshot);
    expect(qs.length).toBeGreaterThanOrEqual(5);
    const result = scoreDrill(qs, qs.map((q) => ({ questionId: q.id, chosenIndex: q.correctIndex, correct: true })));
    expect(result.score).toBe(100);
  });
});
