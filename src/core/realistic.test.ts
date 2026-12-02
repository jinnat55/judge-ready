import { describe, expect, it } from 'vitest';
import { makeSnapshot } from './testing/makeSnapshot';
import { buildFacts } from './facts/buildFacts';
import { runRules } from './rules/engine';
import { generateQuestions } from './drill/generateQuestions';
import { getPack } from '../rules';
import type { CommitInfo, Finding } from './types';

/**
 * Realistic README / manifest samples (the shapes hackathon repos actually have) run through the real LaunchPad pack.
 * Each case pins a false positive or false negative found during QA.
 */
const pack = getPack('launchpad-hacks');

function check(files: Record<string, string>, commits: Array<Partial<CommitInfo>> = []) {
  const cs = commits.map((c, i) => ({
    sha: `${i}`.padStart(40, 'a'), message: '', authorName: 'A', authorEmail: 'a@example.com', authorLogin: 'a', authorType: 'User',
    authoredAt: '2026-12-02T10:00:00Z', committedAt: '2026-12-02T10:00:00Z', trailers: [], ...c,
  })) as CommitInfo[];
  const snapshot = makeSnapshot(files, { commits: cs, source: 'github' });
  const facts = buildFacts(snapshot, pack);
  const findings = runRules(pack, snapshot, facts);
  const by = (id: string): Finding => findings.find((f) => f.ruleId === id) as Finding;
  return { snapshot, facts, findings, by };
}

describe('evidence-linked findings', () => {
  it('every finding has a status, a reason, a fix hint and the places it looked', () => {
    const { findings } = check({ 'README.md': '# Notes\nA notes app.\n', 'package.json': '{"dependencies":{"react":"18"}}' });
    for (const f of findings) {
      expect(['pass', 'warn', 'fail', 'unknown']).toContain(f.status);
      expect(f.message.length).toBeGreaterThan(10);
      expect(f.fixHint.length).toBeGreaterThan(10);
      expect(f.description.length).toBeGreaterThan(10);
      expect(f.lookedIn.length).toBeGreaterThan(0);
    }
  });
  it('a FAIL with no evidence still names the file it searched', () => {
    const { by } = check({ 'README.md': '# Notes\nA notes app.\n' });
    expect(by('honest-limitations').status).toBe('fail');
    expect(by('honest-limitations').evidence).toHaveLength(0);
    expect(by('honest-limitations').lookedIn).toContain('README.md');
    expect(by('third-party-disclosure').status).toBe('unknown');
    expect(by('third-party-disclosure').lookedIn.join(' ')).toMatch(/no supported manifest/);
  });
});

describe('AI disclosure (false positives / negatives)', () => {
  it('a product "AI features" section is not an AI-use disclosure', () => {
    const { by } = check({ 'README.md': '# Summ\n## AI features\nUses the Google Gemini API and OpenAI GPT-4o to summarise documents.\n' });
    expect(by('ai-disclosure').status).not.toBe('pass');
  });
  it('a disclosure that omits a tool seen in the history is a warning, not a pass', () => {
    const { by } = check({ 'README.md': '# X\n## AI Usage Disclosure\nWe used ChatGPT to brainstorm names.\n' }, [
      { message: 'feat: x\n\nCo-Authored-By: Claude <noreply@anthropic.com>', trailers: [{ key: 'Co-Authored-By', value: 'Claude <noreply@anthropic.com>' }] },
    ]);
    expect(by('ai-disclosure').status).toBe('warn');
    expect(by('ai-disclosure').message).toMatch(/Claude/);
  });
  it('an explicit "no AI tools were used" section passes when the history agrees', () => {
    expect(check({ 'README.md': '# X\n## AI disclosure\nNo AI tools were used in this project.\n' }).by('ai-disclosure').status).toBe('pass');
  });
});

describe('setup, limitations, third-party, demo', () => {
  it('"AI Usage Disclosure" is not mistaken for a setup ("usage") heading', () => {
    const { by } = check({ 'README.md': '# X\n## AI Usage Disclosure\nWe used ChatGPT.\n' });
    expect(by('setup-steps').message).not.toMatch(/AI Usage Disclosure/);
  });
  it('Python run steps under "How to run" pass', () => {
    const { by } = check({
      'README.md': '# Bot\n## How to run\n```bash\npip install -r requirements.txt\npython app.py\n```\n',
      'requirements.txt': 'flask==3.0\n',
      'app.py': 'from flask import Flask\napp = Flask(__name__)\nif __name__ == "__main__":\n    app.run()\n',
    });
    expect(by('setup-steps').status).toBe('pass');
    expect(by('entry-point').status).toBe('pass');
    expect(by('third-party-disclosure').message).toMatch(/^The only dependency is/);
  });
  it('"Known issues" and "Limitations & Future Work" count; "Challenges we ran into" does not', () => {
    expect(check({ 'README.md': '# X\n## Known issues\n- No auth yet\n- Data is in memory only\n' }).by('honest-limitations').status).toBe('pass');
    expect(check({ 'README.md': '# X\n## Limitations & Future Work\n- Only English\n- No mobile layout yet\n' }).by('honest-limitations').status).toBe('pass');
    expect(check({ 'README.md': '# X\n## Challenges we ran into\nCORS was hard.\n' }).by('honest-limitations').status).toBe('fail');
  });
  it('a "Built with" list covers runtime deps; PEP 621 pyproject deps are read', () => {
    const js = check({ 'README.md': '# N\n## Built with\n- React and React DOM\n- Zustand for state\n', 'package.json': '{"dependencies":{"react":"18","react-dom":"18","zustand":"4"},"devDependencies":{"vite":"5"}}' });
    expect(js.by('third-party-disclosure').status).toBe('pass');
    const py = check({ 'README.md': '# API\n## Tech stack\nFastAPI served by uvicorn, with pydantic models.\n', 'pyproject.toml': '[project]\nname="x"\ndependencies = [\n  "fastapi>=0.110",\n  "uvicorn[standard]",\n  "pydantic>=2",\n]\n' });
    expect(py.facts.dependencies.map((d) => d.name)).toEqual(['fastapi', 'uvicorn', 'pydantic']);
    expect(py.by('third-party-disclosure').status).toBe('pass');
  });
  it('youtu.be / Loom count as demo videos; Devpost and GitHub links alone do not', () => {
    expect(check({ 'README.md': '# X\n[Watch the demo](https://youtu.be/abc123)\n' }).by('accessible-demo').status).toBe('pass');
    expect(check({ 'README.md': '# X\nLoom: https://www.loom.com/share/abc\n' }).by('accessible-demo').status).toBe('pass');
    expect(check({ 'README.md': '# X\nSee https://devpost.com/software/x and https://github.com/a/b\n' }).by('accessible-demo').status).not.toBe('pass');
  });
  it('event window: a dated "Built during" section and an explicit pre-existing note both pass', () => {
    expect(check({ 'README.md': '# X\n## Built during LaunchPad Hacks\nAll code was written between 1 and 4 December 2026.\n' }).by('event-window').status).toBe('pass');
    expect(check({ 'README.md': '# X\n## Hackathon work\nThe parser existed before the hackathon. During the event we built the UI and the API.\n' }).by('event-window').status).toBe('pass');
  });
  it('framework built-in env vars (import.meta.env.DEV, NODE_ENV) are not reported as undocumented settings', () => {
    const { facts } = check({ 'README.md': '# X\n', 'src/main.ts': 'if (import.meta.env.DEV) console.log(import.meta.env.MODE, import.meta.env.BASE_URL);\nconst e = process.env.NODE_ENV;\nconst k = import.meta.env.VITE_MAP_KEY;\n' });
    expect(facts.envVars.map((v) => v.name)).toEqual(['VITE_MAP_KEY']);
  });
});

describe('secrets (false positives / negatives)', () => {
  const FAKE_OPENAI = ['sk', 'proj', 'abcDEF1234567890abcDEF1234567890abcDEF12'].join('-');
  const FAKE_FIREBASE = ['AIza', 'SyD-9tSrke72PouQMnMX-a7eZSW0jkFMBWY'].join('');
  it('a real-looking OpenAI key fails, and the message says the value is exposed and must be rotated', () => {
    const { by, findings } = check({ 'README.md': '# X\n', 'src/ai.ts': `const key = "${FAKE_OPENAI}";\n` });
    const f = by('no-secrets');
    expect(f.status).toBe('fail');
    expect(f.message).toMatch(/masked here/);
    expect(f.message).toMatch(/already exposed/);
    expect(f.message).toMatch(/rotate/);
    expect(JSON.stringify(findings)).not.toContain(FAKE_OPENAI);
  });
  it('placeholder database URLs in .env.example are documentation, not leaks', () => {
    const { by } = check({ 'README.md': '# X\n', '.env.example': 'OPENAI_API_KEY=your-key-here\nDATABASE_URL=postgres://user:password@localhost:5432/db\n' });
    expect(by('no-secrets').status).toBe('pass');
  });
  it('a Firebase web config key is a warning (public by design, restrict it), not a blocker fail', () => {
    const { by, facts } = check({ 'README.md': '# X\n', 'src/firebase.ts': `export const firebaseConfig = {\n  apiKey: "${FAKE_FIREBASE}",\n  authDomain: "x.firebaseapp.com",\n};\n` });
    expect(facts.secretsFindings[0]?.label).toMatch(/Firebase web API key/);
    expect(by('no-secrets').status).toBe('warn');
  });
  it('the same Google-style key outside a Firebase config still fails (it may be a server key)', () => {
    expect(check({ 'README.md': '# X\n', 'server.py': `GEMINI_KEY = "${FAKE_FIREBASE}"\n` }).by('no-secrets').status).toBe('fail');
  });
});

describe('external services', () => {
  it('a fetch to api.openai.com and the openai SDK are one service, and the Vercel AI SDK is not "vercel.com"', () => {
    const { by, facts } = check({
      'README.md': '# X\n',
      'app.py': 'import openai\nimport requests\nrequests.post("https://api.openai.com/v1/chat")\n',
      'src/chat.ts': 'import { streamText } from "ai";\n',
    });
    expect(facts.externalApiCalls.some((c) => c.host === 'vercel.com')).toBe(false);
    expect(by('external-services').message).toMatch(/mention: api\.openai\.com\./);
  });
});

describe('drill: no ambiguous questions', () => {
  const files = {
    'README.md': '# X\n## Run\n```\nnpm run dev\n```\n',
    'package.json': '{"dependencies":{"axios":"1","ky":"1","express":"4","dotenv":"16"},"scripts":{"dev":"node server.js"}}',
    'package-lock.json': '{}',
    'yarn.lock': '',
    'server.js': 'const express = require("express");\n',
  };
  it('two HTTP clients -> no "which dependency makes HTTP requests" question; two lockfiles -> no package-manager question', () => {
    const { facts, snapshot } = check(files);
    for (const seed of [1, 2, 3, 4, 5]) {
      const qs = generateQuestions(facts, snapshot, { seed });
      expect(qs.some((q) => q.prompt.includes('making HTTP requests'))).toBe(false);
      expect(qs.some((q) => q.category === 'package-manager')).toBe(false);
      const run = qs.find((q) => q.category === 'run-command');
      expect(run?.options[run.correctIndex]).toBe('npm run dev'); // what the README says, not a guess from lockfiles
      for (const q of qs) {
        expect(new Set(q.options).size).toBe(4);
        if (q.category !== 'license') expect(q.evidence.length).toBeGreaterThan(0); // every question names its source file ("No license" cites the tree)
      }
    }
  });
  it('VITE_ variables: the explanation warns that the value ships to the browser', () => {
    const { facts, snapshot } = check({ 'README.md': '# X\n', 'src/geo.ts': 'const k = import.meta.env.VITE_MAP_KEY;\nfetch(`https://api.maptiler.com/x?key=${k}`);\n' });
    const q = generateQuestions(facts, snapshot, { seed: 1 }).find((x) => x.category === 'secrets-source');
    expect(q?.explanation).toMatch(/browser bundle/);
  });
});
