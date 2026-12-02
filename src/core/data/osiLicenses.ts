/**
 * OSI-approved SPDX ids recognised by the license analyzer (subset covering >99% of hackathon repos). FINAL data.
 * Source: https://opensource.org/licenses (checked 2026-12). Add ids here, never in code.
 */
export const OSI_LICENSES: Readonly<Record<string, string>> = {
  'MIT': 'MIT License',
  'Apache-2.0': 'Apache License 2.0',
  'BSD-2-Clause': 'BSD 2-Clause "Simplified" License',
  'BSD-3-Clause': 'BSD 3-Clause "New" or "Revised" License',
  'ISC': 'ISC License',
  'MPL-2.0': 'Mozilla Public License 2.0',
  'GPL-2.0': 'GNU General Public License v2.0',
  'GPL-2.0-only': 'GNU General Public License v2.0 only',
  'GPL-2.0-or-later': 'GNU General Public License v2.0 or later',
  'GPL-3.0': 'GNU General Public License v3.0',
  'GPL-3.0-only': 'GNU General Public License v3.0 only',
  'GPL-3.0-or-later': 'GNU General Public License v3.0 or later',
  'LGPL-2.1': 'GNU Lesser General Public License v2.1',
  'LGPL-2.1-only': 'GNU Lesser General Public License v2.1 only',
  'LGPL-3.0': 'GNU Lesser General Public License v3.0',
  'LGPL-3.0-only': 'GNU Lesser General Public License v3.0 only',
  'AGPL-3.0': 'GNU Affero General Public License v3.0',
  'AGPL-3.0-only': 'GNU Affero General Public License v3.0 only',
  'EPL-2.0': 'Eclipse Public License 2.0',
  'Unlicense': 'The Unlicense',
  '0BSD': 'BSD Zero Clause License',
  'Zlib': 'zlib License',
  'BSL-1.0': 'Boost Software License 1.0',
  'Artistic-2.0': 'Artistic License 2.0',
  'MIT-0': 'MIT No Attribution',
  'UPL-1.0': 'Universal Permissive License v1.0',
};

/**
 * Ordered text fingerprints for the file-heuristic fallback (first match wins). Matching is
 * case-insensitive on whitespace-collapsed license text.
 */
export const LICENSE_FINGERPRINTS: ReadonlyArray<{ spdxId: string; pattern: RegExp }> = [
  { spdxId: 'AGPL-3.0', pattern: /GNU AFFERO GENERAL PUBLIC LICENSE\s+Version 3/i },
  { spdxId: 'LGPL-3.0', pattern: /GNU LESSER GENERAL PUBLIC LICENSE\s+Version 3/i },
  { spdxId: 'LGPL-2.1', pattern: /GNU LESSER GENERAL PUBLIC LICENSE\s+Version 2\.1/i },
  { spdxId: 'GPL-3.0', pattern: /GNU GENERAL PUBLIC LICENSE\s+Version 3/i },
  { spdxId: 'GPL-2.0', pattern: /GNU GENERAL PUBLIC LICENSE\s+Version 2/i },
  { spdxId: 'Apache-2.0', pattern: /Apache License,?\s+Version 2\.0/i },
  { spdxId: 'MPL-2.0', pattern: /Mozilla Public License,?\s+(Version|v\.?)\s*2\.0/i },
  { spdxId: 'MIT-0', pattern: /MIT No Attribution/i },
  { spdxId: 'MIT', pattern: /Permission is hereby granted, free of charge, to any person obtaining a copy/i },
  { spdxId: 'BSD-3-Clause', pattern: /Neither the name of .* nor the names of its\s+contributors/i },
  { spdxId: 'BSD-2-Clause', pattern: /Redistributions in binary form must reproduce the above copyright/i },
  { spdxId: 'ISC', pattern: /Permission to use, copy, modify, and\/or distribute this software for any/i },
  { spdxId: 'Unlicense', pattern: /This is free and unencumbered software released into the public domain/i },
  { spdxId: 'BSL-1.0', pattern: /Boost Software License - Version 1\.0/i },
];
