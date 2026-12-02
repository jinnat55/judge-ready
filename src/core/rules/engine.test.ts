import { describe, expect, it } from 'vitest';
import { runRules } from './engine';
import { emptyFacts } from '../facts/buildFacts';
import { makePack, makeRule, makeSnapshot } from '../testing/makeSnapshot';

describe('runRules', () => {
  it('runs rules in pack order, copies rule metadata, and builds evidence URLs at the scanned sha', () => {
    const rule = { ...makeRule('license'), id: 'lic', fixHint: 'Add a LICENSE' };
    const snap = makeSnapshot({ LICENSE: 'Permission is hereby granted, free of charge, to any person obtaining a copy' }, { githubLicenseSpdx: 'MIT' });
    const facts = { ...emptyFacts(), licenseInfo: { path: 'LICENSE', spdxId: 'MIT', name: 'MIT License', osiApproved: true, source: 'github-api' as const } };
    const [f] = runRules(makePack([rule]), snap, facts);
    expect(f).toMatchObject({ ruleId: 'lic', severity: 'blocker', status: 'pass', fixHint: 'Add a LICENSE' });
    expect(f!.evidence[0]!.url).toBe(`https://github.com/test-owner/test-repo/blob/${'f'.repeat(40)}/LICENSE`);
  });
  it('turns an analyzer exception into status unknown instead of crashing', () => {
    const rule = makeRule('thirdParty');
    // facts.dependencies is not an array -> analyzer throws a TypeError
    const facts = { ...emptyFacts(), dependencies: null as unknown as [] };
    const snap = makeSnapshot({ 'package.json': '{}' });
    const [f] = runRules(makePack([rule]), snap, facts);
    expect(f!.status).toBe('unknown');
    expect(f!.message).toMatch(/could not run/);
  });
  it('omits evidence URLs for fixture snapshots', () => {
    const rule = makeRule('license');
    const snap = makeSnapshot({}, { source: 'fixture' });
    const facts = { ...emptyFacts(), licenseInfo: { path: 'LICENSE', spdxId: 'MIT', name: 'MIT License', osiApproved: true, source: 'github-api' as const } };
    expect(runRules(makePack([rule]), snap, facts)[0]!.evidence.every((e) => e.url === undefined)).toBe(true);
  });
});
