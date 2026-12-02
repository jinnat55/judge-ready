import { describe, expect, it } from 'vitest';
import { checkExternalApi, extractExternalApiCalls } from './externalApi';
import { makeCtx, makeRule, makeSnapshot } from '../testing/makeSnapshot';

describe('extractExternalApiCalls', () => {
  it.skip('finds literal URLs, SDK imports and dynamic calls; strips query strings; skips localhost', () => {
    const snap = makeSnapshot({
      'src/w.ts': 'fetch(`https://api.open-meteo.com/v1/forecast?lat=${a}`)\nfetch("http://localhost:3000/x")\nfetch(url)',
      'src/ai.ts': "import OpenAI from 'openai';",
      'app.py': 'requests.post("https://api.openai.com/v1/chat/completions")',
    });
    const facts = extractExternalApiCalls(snap);
    const keyed = facts.map((f) => `${f.via}:${f.host ?? 'dynamic'}`).sort();
    expect(keyed).toEqual(['fetch:api.open-meteo.com', 'fetch:dynamic', 'requests:api.openai.com', 'sdk:api.openai.com']);
    expect(facts.find((f) => f.host === 'api.open-meteo.com')!.url).toBe('https://api.open-meteo.com/v1/forecast');
  });
});

describe('checkExternalApi', () => {
  it.skip('warn when a host is never mentioned in docs', () => {
    const snap = makeSnapshot({ 'README.md': '# x' });
    const out = checkExternalApi(makeCtx(snap, { readmePath: 'README.md', externalApiCalls: [{ host: 'api.stripe.com', url: null, via: 'sdk', sdk: 'stripe', refs: [{ path: 'a.ts', line: 1 }] }] }, makeRule('externalApi')));
    expect(out.status).toBe('warn');
  });
});
