import { describe, expect, it } from 'vitest';
import { checkLimitations } from './limitations';
import { parseReadmeSections } from './readme';
import { makeCtx, makeRule, makeSnapshot } from '../testing/makeSnapshot';

const rule = makeRule('limitations');
const run = (md: string) => checkLimitations(makeCtx(makeSnapshot({ 'README.md': md }), { readmePath: 'README.md', readmeSections: parseReadmeSections(md) }, rule));

describe('checkLimitations', () => {
  it.skip('pass: limitations heading with 2 bullets', () => expect(run('## Known limitations\n- no offline mode\n- English only').status).toBe('pass'));
  it.skip('warn: thin limitations section', () => expect(run('## Limitations\nSome.').status).toBe('warn'));
  it.skip('warn: only future work', () => expect(run("## What's next\n- add auth\n- add tests").status).toBe('warn'));
  it.skip('fail: none', () => expect(run('# App\nhello').status).toBe('fail'));
});
