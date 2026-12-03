import type { RulePack } from '../core/types';
import { JudgeReadyError } from '../core/errors';
import { validateRulePack } from '../core/rules/engine';
import { CUSTOM_PACK_ID, getCustomPack } from './customPack';
import launchpadHacks from './packs/launchpad-hacks.json';
import genericDevpost from './packs/generic-devpost.json';

/**
 * Bundled rule packs, in picker order. Adding a pack = drop a JSON file in ./packs and add one line here.
 * Packs are validated at runtime by validateRulePack() in core/rules/engine.ts (getPack must call it).
 */
export const BUNDLED_PACKS: readonly unknown[] = [launchpadHacks, genericDevpost];

export const DEFAULT_PACK_ID = 'launchpad-hacks';

/** Lightweight list for the picker (no validation needed). FINAL. */
export const PACK_OPTIONS: ReadonlyArray<{ id: string; name: string; description: string }> = [
  { id: launchpadHacks.id, name: launchpadHacks.name, description: launchpadHacks.description },
  { id: genericDevpost.id, name: genericDevpost.name, description: genericDevpost.description },
];

/**
 * Return the validated pack by id.
 * @throws JudgeReadyError('unknown-pack') if missing; ('invalid-pack') via validateRulePack.
 */
const packCache = new Map<string, RulePack>();
export function getPack(id: string): RulePack {
  if (id === CUSTOM_PACK_ID) {
    const custom = getCustomPack();
    if (!custom) throw new JudgeReadyError('unknown-pack', 'No custom rule pack is loaded. Paste your pack JSON first.');
    return validateRulePack(custom);
  }
  const cached = packCache.get(id);
  if (cached) return cached;
  const raw = BUNDLED_PACKS.find((p) => typeof p === 'object' && p !== null && (p as { id?: unknown }).id === id);
  if (!raw) throw new JudgeReadyError('unknown-pack', `No rule pack with id "${id}".`);
  const pack = validateRulePack(raw);
  packCache.set(id, pack);
  return pack;
}
