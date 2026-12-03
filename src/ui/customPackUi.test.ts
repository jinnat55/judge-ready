import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CustomPackEditor } from './components/CustomPackEditor';
import { LandingScreen } from './screens/LandingScreen';
import { ResultsScreen } from './screens/ResultsScreen';
import { DEFAULT_PACK_ID, PACK_OPTIONS } from '../rules';
import { FIXTURES } from '../core/fixtures/loadFixture';
import { CUSTOM_PACK_ID, CUSTOM_PACK_LABEL, setCustomPack } from '../rules/customPack';
import { validatePackObject } from '../rules/validatePack';
import genericDevpost from '../rules/packs/generic-devpost.json';
import { runCheck } from '../core/pipeline';

const noop = () => undefined;

describe('custom pack UI', () => {
  it('the Landing screen offers a third option for your own pack', () => {
    const html = renderToStaticMarkup(h(LandingScreen, { packOptions: PACK_OPTIONS, defaultPackId: DEFAULT_PACK_ID, lastInput: null, error: null, selfRepoUrl: 'x', fixtures: FIXTURES, onSubmit: noop }));
    expect(html).toContain('Use your own rule pack (JSON)');
    expect(html.match(/name="pack"/g)).toHaveLength(3);
  });
  it('the editor has a textarea, file picker, template button and an aria-live error list', () => {
    const html = renderToStaticMarkup(h(CustomPackEditor, { text: '{', onText: noop, errors: ['$.rules[0].severity: bad'], okMessage: null, onValidate: noop, onFile: noop, onDownloadTemplate: noop }));
    expect(html).toContain('<textarea');
    expect(html).toContain('type="file"');
    expect(html).toContain('Download template');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('1 problem found');
    expect(html).toContain('$.rules[0].severity: bad');
    expect(html).toContain('Rule pack format');
  });
  it('Results labels a custom pack as not verified, with the pack name', async () => {
    const v = validatePackObject(genericDevpost);
    if (!v.ok) throw new Error('invalid');
    setCustomPack({ ...v.pack, name: 'Spring Jam checks' });
    const r = await runCheck({ kind: 'fixture', fixtureId: 'sample-weak', packId: CUSTOM_PACK_ID }, { fixtureDelayMs: 0 });
    const html = renderToStaticMarkup(h(ResultsScreen, { report: r, onStartDrill: noop, onRescan: noop, onReset: noop }));
    expect(html).toContain(CUSTOM_PACK_LABEL);
    expect(html).toContain('Spring Jam checks');
    expect(html).toContain('DEMO DATA - NOT A LIVE REPOSITORY SCAN');
    setCustomPack(null);
  });
});
