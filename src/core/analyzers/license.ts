import type { AnalyzerFn, LicenseInfo, RepoSnapshot } from '../types';
import { LICENSE_FINGERPRINTS, OSI_LICENSES } from '../data/osiLicenses';
import { outcome, param } from './util';
import { parseTomlLite } from './thirdParty';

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
 */
export function extractLicense(snapshot: RepoSnapshot): LicenseInfo {
  const path =
    snapshot.tree
      .filter((e) => e.type === 'blob' && !e.path.includes('/') && LICENSE_FILE_RE.test(e.path))
      .map((e) => e.path)
      .sort()[0] ?? null;
  const build = (spdxId: string | null, source: LicenseInfo['source']): LicenseInfo => ({
    path,
    spdxId,
    name: spdxId === null ? null : OSI_LICENSES[spdxId] ?? spdxId,
    osiApproved: spdxId === null ? null : Object.prototype.hasOwnProperty.call(OSI_LICENSES, spdxId),
    source: spdxId === null ? 'none' : source,
  });

  const gh = snapshot.githubLicenseSpdx;
  if (gh && gh !== 'NOASSERTION') return build(gh, 'github-api');

  if (path !== null) {
    const text = (snapshot.files[path] ?? '').replace(/\s+/g, ' ');
    for (const fp of LICENSE_FINGERPRINTS) {
      if (fp.pattern.test(text)) return build(fp.spdxId, 'file-heuristic');
    }
  }

  const manifest = manifestLicense(snapshot);
  if (manifest) return build(manifest, 'package-manifest');
  return build(null, 'none');
}

function manifestLicense(snapshot: RepoSnapshot): string | null {
  const pkg = snapshot.files['package.json'];
  if (pkg) {
    try {
      const j = JSON.parse(pkg) as { license?: unknown };
      if (typeof j.license === 'string' && j.license.trim()) return j.license.trim();
      if (j.license && typeof j.license === 'object') {
        const t = (j.license as { type?: unknown }).type;
        if (typeof t === 'string' && t.trim()) return t.trim();
      }
    } catch {
      /* malformed manifest: ignore */
    }
  }
  const py = snapshot.files['pyproject.toml'];
  if (py) {
    try {
      const toml = parseTomlLite(py);
      const v = toml['project']?.['license'];
      if (typeof v === 'string' && v.trim()) return v.trim();
      if (v && !Array.isArray(v) && typeof v === 'object' && typeof v['text'] === 'string') return v['text'].trim();
      const t = toml['project.license']?.['text'];
      if (typeof t === 'string' && t.trim()) return t.trim();
    } catch {
      /* ignore */
    }
  }
  return null;
}

/**
 * Rule check. params: { requireOsi?: boolean (default true) }.
 * - fail: no license file AND spdxId null  -> "No license file found. Without one, others cannot legally reuse your code."
 * - warn: license file present but not recognised (spdxId null), OR requireOsi && osiApproved === false,
 *         OR license only declared in a manifest (no file).
 * - pass: license file present and spdxId recognised (and OSI-approved if required). Message names it ("MIT License detected in LICENSE").
 * Evidence: the license file path; source of detection.
 */
export const checkLicense: AnalyzerFn = (ctx) => {
  const info = ctx.facts.licenseInfo;
  const requireOsi = param<boolean>(ctx.rule.params, 'requireOsi', true);
  const fileEv = info.path ? [{ label: info.path, path: info.path }] : [];
  if (!info.path && !info.spdxId) {
    return outcome.fail('No license file found. Without one, others cannot legally reuse your code.');
  }
  if (!info.path) {
    return outcome.warn(
      `A license (${info.spdxId}) is declared in project metadata, but there is no LICENSE file at the repository root.`,
      [{ label: `Detected from ${info.source}` }],
    );
  }
  if (!info.spdxId) {
    return outcome.warn(`A license file (${info.path}) exists, but it was not recognised as a standard license.`, fileEv);
  }
  const label = info.name ?? info.spdxId;
  if (requireOsi && info.osiApproved === false) {
    return outcome.warn(`${label} detected in ${info.path}, but it is not on the OSI-approved list this hackathon asks for.`, [
      ...fileEv,
      { label: `Detected from ${info.source}` },
    ]);
  }
  return outcome.pass(`${label} detected in ${info.path}.`, [...fileEv, { label: `Detected from ${info.source}` }]);
};
