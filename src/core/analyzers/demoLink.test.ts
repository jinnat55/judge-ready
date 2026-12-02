import { describe, expect, it } from 'vitest';
import { checkDemoLink, extractDemoLinks } from './demoLink';
import { parseReadmeSections } from './readme';
import { makeCtx, makeRule, makeSnapshot } from '../testing/makeSnapshot';
import type { DemoLink } from '../types';

describe('extractDemoLinks', () => {
  it.skip('classifies and orders links, ignores unrelated URLs, adds repo homepage', () => {
    const md = '# App\n[![badge](https://img.shields.io/x.svg)](https://www.npmjs.com/package/x)\nDocs: https://react.dev/learn\n## Demo\n- [Live](https://my-app.netlify.app/)\n- https://youtu.be/abc123\n- Devpost: https://devpost.com/software/my-app';
    const links = extractDemoLinks(makeSnapshot({ 'README.md': md }, { homepage: 'https://my-app.netlify.app' }), parseReadmeSections(md));
    expect(links.map((l) => [l.kind, l.host])).toEqual([['video', 'youtu.be'], ['live-demo', 'my-app.netlify.app'], ['devpost', 'devpost.com']]);
  });
});

describe('checkDemoLink', () => {
  const link = (kind: DemoLink['kind'], url: string): DemoLink => ({ kind, url, host: new URL(url).hostname, foundIn: { path: 'README.md', line: 3 } });
  it.skip('requireVideo: warn with only a live demo', () => {
    const out = checkDemoLink(makeCtx(makeSnapshot({}), { demoLinks: [link('live-demo', 'https://a.vercel.app')] }, makeRule('demoLink', { requireVideo: true })));
    expect(out.status).toBe('warn');
  });
  it.skip('default: pass with a live demo, message says links are not opened', () => {
    const out = checkDemoLink(makeCtx(makeSnapshot({}), { demoLinks: [link('live-demo', 'https://a.vercel.app')] }, makeRule('demoLink')));
    expect(out.status).toBe('pass');
    expect(out.message).toMatch(/not (opened|verified)/i);
  });
  it.skip('fail with none', () => {
    expect(checkDemoLink(makeCtx(makeSnapshot({}), {}, makeRule('demoLink'))).status).toBe('fail');
  });
});
