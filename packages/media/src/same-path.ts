/**
 * Comparing paths of the export folders as the systems do: macOS and Windows mostly do not distinguish upper and lower
 * case, and a name with umlauts may come back in another spelling than it was written in.
 */
import { resolve } from "node:path";
import { realpathSync } from "node:fs";

/** Whether two paths name the same file or folder. */
export function isSamePath(pathA: string, pathB: string): boolean {
  return toPathKey(pathA) === toPathKey(pathB);
}

/** A path as the text by which it is compared: paths of the same file or folder have the same one. */
export function toPathKey(path: string): string {
  return resolve(path).normalize("NFC").toLowerCase();
}

/** Whether two paths name the same file. */
export function isSameFile(pathA: string, pathB: string): boolean {
  const keysB = getPathKeys(pathB);
  return getPathKeys(pathA).some((key) => keysB.includes(key));
}

/**
 * The paths under which a file counts as the same: as written and with links resolved. Regardless of case and of how an
 * umlaut is stored (`toPathKey`), because macOS and Windows mostly do not distinguish them; where the system does, that
 * protects one file too many, never one too few.
 */
export function getPathKeys(path: string): string[] {
  const keys = [toPathKey(path)];
  try {
    keys.push(toPathKey(realpathSync.native(path)));
  } catch {
    // Not there (drive unplugged): the path as written has to do.
  }
  return keys;
}
