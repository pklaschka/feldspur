/**
 * What the UI remembers in `localStorage`: small settings (width of the bar, the place last open per project) and the
 * drafts of new transcript lines. Nothing may depend on it: without storage (blocked, full, damaged) the defaults apply
 * and what is remembered lasts until restart. Nothing of this belongs in the project file: it is for this machine, not
 * for the project.
 */

/** Reads a remembered setting; `null` when there is none or storage is out of reach. */
export function readStored(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** Remembers a setting on this machine; without storage the choice lasts until restart. */
export function writeStored(key: string, value: string): void {
  try {
    globalThis.localStorage?.setItem(key, value);
  } catch {
    // without storage the choice lasts until restart
  }
}
