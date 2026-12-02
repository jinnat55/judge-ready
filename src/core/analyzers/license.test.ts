import { describe, expect, it } from 'vitest';
import { checkLicense, extractLicense } from './license';
import { makeCtx, makeRule, makeSnapshot } from '../testing/makeSnapshot';

const MIT_TEXT = 'MIT License\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software';
const APACHE_TEXT = 'Apache License\nVersion 2.0, January 2004';

describe('extractLicense', () => {
  it.skip('prefers GitHub metadata', () => {
    const info = extractLicense(makeSnapshot({ LICENSE: APACHE_TEXT }, { githubLicenseSpdx: 'MIT' }));
    expect(info).toEqual({ path: 'LICENSE', spdxId: 'MIT', name: 'MIT License', osiApproved: true, source: 'github-api' });
  });
  it.skip('falls back to file fingerprint when metadata is NOASSERTION', () => {
    const info = extractLicense(makeSnapshot({ 'LICENSE.md': MIT_TEXT }, { githubLicenseSpdx: 'NOASSERTION' }));
    expect(info).toMatchObject({ path: 'LICENSE.md', spdxId: 'MIT', source: 'file-heuristic' });
  });
  it.skip('uses package.json license when no file', () => {
    const info = extractLicense(makeSnapshot({ 'package.json': '{"license":"ISC"}' }));
    expect(info).toMatchObject({ path: null, spdxId: 'ISC', source: 'package-manifest', osiApproved: true });
  });
  it.skip('returns none', () => {
    expect(extractLicense(makeSnapshot({ 'a.py': '' }))).toEqual({ path: null, spdxId: null, name: null, osiApproved: null, source: 'none' });
  });
});

describe('checkLicense', () => {
  const rule = makeRule('license', { requireOsi: true });
  it.skip('pass with recognised file', () => {
    const out = checkLicense(makeCtx(makeSnapshot({ LICENSE: MIT_TEXT }), { licenseInfo: { path: 'LICENSE', spdxId: 'MIT', name: 'MIT License', osiApproved: true, source: 'file-heuristic' } }, rule));
    expect(out.status).toBe('pass');
    expect(out.message).toMatch(/MIT/);
  });
  it.skip('warn when unrecognised file', () => {
    const out = checkLicense(makeCtx(makeSnapshot({ LICENSE: 'All rights reserved' }), { licenseInfo: { path: 'LICENSE', spdxId: null, name: null, osiApproved: null, source: 'none' } }, rule));
    expect(out.status).toBe('warn');
  });
  it.skip('warn when manifest-only', () => {
    const out = checkLicense(makeCtx(makeSnapshot({}), { licenseInfo: { path: null, spdxId: 'MIT', name: 'MIT License', osiApproved: true, source: 'package-manifest' } }, rule));
    expect(out.status).toBe('warn');
  });
  it.skip('fail when none', () => {
    expect(checkLicense(makeCtx(makeSnapshot({}), {}, rule)).status).toBe('fail');
  });
});
