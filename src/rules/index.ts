import type { RulePack } from '../core/types';
import { notImplemented } from '../core/errors';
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
 * TODO(sonnet): implement (find in BUNDLED_PACKS by `id`, then validateRulePack). Memoise per id.
 */
export function getPack(id: string): RulePack {
  return notImplemented(`getPack(${id})`);
}
