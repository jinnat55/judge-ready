import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ANALYZER_IDS, validatePackText } from './validatePack';

const doc = readFileSync(join(__dirname, '..', '..', 'docs', 'RULE_PACK_FORMAT.md'), 'utf8');

describe('docs/RULE_PACK_FORMAT.md', () => {
  it('lists exactly the analyzer ids in the registry', () => {
    const block = doc.split('<!-- ANALYZER-LIST:START -->')[1]?.split('<!-- ANALYZER-LIST:END -->')[0] ?? '';
    const ids = [...block.matchAll(/^\| `([A-Za-z]+)` \|/gm)].map((m) => m[1]).filter((id) => id !== 'analyzerId').sort();
    expect(ids).toEqual([...ANALYZER_IDS].sort());
  });
  it('its JSON examples are valid packs', () => {
    const blocks = [...doc.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => m[1] ?? '');
    expect(blocks.length).toBeGreaterThanOrEqual(2);
    for (const b of blocks) {
      const r = validatePackText(b);
      expect(r.ok, JSON.stringify(r)).toBe(true);
    }
  });
});
