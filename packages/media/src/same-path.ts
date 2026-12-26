/**
 * Comparing paths of the export folders as the systems do: macOS and Windows mostly do not distinguish upper and lower
 * case, and a name with umlauts may come back in another spelling than it was written in.
 */
import { resolve } from "node:path";

/** Whether two paths name the same file or folder. */
export function isSamePath(pathA: string, pathB: string): boolean {
  return toPathKey(pathA) === toPathKey(pathB);
}

/** A path as the text by which it is compared: paths of the same file or folder have the same one. */
export function toPathKey(path: string): string {
  return resolve(path).normalize("NFC").toLowerCase();
}
