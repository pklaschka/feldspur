/**
 * Files an export never overwrites or removes, even if they have the name of one of its files: the originals of all
 * sources of the project and the open project file. They can lie in an export folder when a project was opened from
 * there or a file of an export was collected as a source.
 */
import { realpathSync } from "node:fs";
import { resolve } from "node:path";
import type { ProjectStore } from "@feldspur/core";

/** Tells of a path whether the export must keep its hands off it. */
export type ProtectionCheck = (path: string) => boolean;

/**
 * The paths under which a file counts as the same: as written and with links resolved. Regardless of case, because macOS
 * and Windows mostly do not distinguish it; where the system does, that protects one file too many, never one too few.
 */
function getPathKeys(path: string): string[] {
  const keys = [resolve(path).toLowerCase()];
  try {
    keys.push(realpathSync.native(path).toLowerCase());
  } catch {
    // Not there (drive unplugged): the path as written has to do.
  }
  return keys;
}

/** Whether two paths name the same file. */
export function isSameFile(pathA: string, pathB: string): boolean {
  const keysB = getPathKeys(pathB);
  return getPathKeys(pathA).some((key) => keysB.includes(key));
}

/** The check for a project, with the paths its sources have now. */
export function createProtectionCheck(store: ProjectStore): ProtectionCheck {
  const originalPaths = store
    .listSessions()
    .flatMap((session) => store.listSources(session.id).map((source) => source.originalPath));
  const protectedKeys = new Set([...originalPaths, store.path].flatMap(getPathKeys));
  return (path) => getPathKeys(path).some((key) => protectedKeys.has(key));
}
