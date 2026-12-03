import type { RulePack } from '../core/types';

/**
 * The user's own rule pack, held in module memory only (never written to browser storage, never sent anywhere).
 * Gone on reload. Registered under a fixed pack id so the normal pipeline can resolve it via getPack().
 */
export const CUSTOM_PACK_ID = 'custom-pack';
export const CUSTOM_PACK_LABEL = 'Custom pack (your JSON, not verified by Judge-Ready)';

let current: RulePack | null = null;

export function setCustomPack(pack: RulePack | null): void {
  current = pack;
}
export function getCustomPack(): RulePack | null {
  return current;
}
export function isCustomPackId(id: string): boolean {
  return id === CUSTOM_PACK_ID;
}

let currentText = '';
/** The last JSON text the user pasted (memory only), so the box is refilled after a failed scan. */
export function setCustomPackText(text: string): void {
  currentText = text;
}
export function getCustomPackText(): string {
  return currentText;
}
