/**
 * What every file and folder name Feldspur makes up has to respect on Windows, macOS and Linux, besides the forbidden
 * characters: a length limit and names Windows reserves. Used for the files of an export (`export-names.ts`) and the
 * copies of the originals (`originals-copy.ts`).
 */

/**
 * Names Windows reserves for devices, also with an extension (“CON.txt”) and regardless of case. The superscript digits
 * count too.
 */
const RESERVED_NAME = /^(?:con|prn|aux|nul|(?:com|lpt)[0-9¹²³])(?=\.|$)/i;

/** Puts “_” before a name Windows reserves for a device; leaves every other name as it is. */
export function escapeReservedName(name: string): string {
  return RESERVED_NAME.test(name) ? `_${name}` : name;
}

/**
 * The beginning of a name, never cutting a character (such as an emoji) in half.
 *
 * @param maxLength Limit in UTF-16 units, as Windows and macOS count.
 * @param maxBytes Limit in UTF-8 bytes, as Linux counts (255 for a whole name).
 */
export function getNameStart(name: string, maxLength: number, maxBytes: number): string {
  let start = "";
  let byteCount = 0;
  for (const character of name) {
    byteCount += Buffer.byteLength(character);
    if (start.length + character.length > maxLength || byteCount > maxBytes) break;
    start += character;
  }
  return start;
}
