/**
 * Comparing paths of the export folders as the systems do: macOS and Windows mostly do not distinguish upper and lower
 * case, and a name with umlauts may come back in another spelling than it was written in.
 */
import { resolve } from "node:path";

/** A path as the text by which it is compared: paths of the same file or folder have the same one. */
export const toPathKey = (path: string): string => resolve(path).normalize("NFC").toLowerCase();

/** Whether two paths name the same file or folder. */
export const isSamePath = (pathA: string, pathB: string): boolean => toPathKey(pathA) === toPathKey(pathB);
