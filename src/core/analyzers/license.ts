import type { AnalyzerFn, LicenseInfo, RepoSnapshot } from '../types';
import { notImplemented } from '../errors';

/** Root license file names, case-insensitive: LICENSE, LICENSE.md, LICENSE.txt, LICENCE*, COPYING*. */
export const LICENSE_FILE_RE = /^(LICEN[CS]E|COPYING)(\.[a-z]+)?$/i;

/**
 * Extract license info. Order of precedence:
 *  1. snapshot.githubLicenseSpdx if non-null and !== 'NOASSERTION'  -> source 'github-api'
 *  2. root license file text matched against LICENSE_FINGERPRINTS (data/osiLicenses.ts) -> 'file-heuristic'
 *  3. package.json "license" field or pyproject [project].license (string or {text}) -> 'package-manifest'
 *  4. otherwise spdxId null, source 'none'.
 * `path` = first root tree blob matching LICENSE_FILE_RE (even if unrecognised). name from OSI_LICENSES or the SPDX id.
 * osiApproved = spdxId in OSI_LICENSES (null when spdxId null).
 * TODO(sonnet): implement.
 */
export function extractLicense(snapshot: RepoSnapshot): LicenseInfo {
  return notImplemented(`extractLicense(${snapshot.repo.repo})`);
}

/**
 * Rule check. params: { requireOsi?: boolean (default true) }.
 * - fail: no license file AND spdxId null  -> "No license file found. Without one, others cannot legally reuse your code."
 * - warn: license file present but not recognised (spdxId null), OR requireOsi && osiApproved === false,
 *         OR license only declared in a manifest (no file).
 * - pass: license file present and spdxId recognised (and OSI-approved if required). Message names it ("MIT License detected in LICENSE").
 * Evidence: the license file path; source of detection.
 * TODO(sonnet): implement.
 */
export const checkLicense: AnalyzerFn = (ctx) => notImplemented(`checkLicense(${ctx.rule.id})`);
