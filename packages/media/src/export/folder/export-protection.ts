/**
 * Files an export never overwrites or removes, even if they have the name of one of its files: the originals of all
 * sources of the project and the open project file. They can lie in an export folder when a project was opened from
 * there or a file of an export was collected as a source.
 */
import type { ProjectStore } from "@feldspur/core";
import { getPathKeys } from "../../same-path.ts";

/** Tells of a path whether the export must keep its hands off it. */
export type ProtectionCheck = (path: string) => boolean;

/** The check for a project, with the paths its sources have now. */
export function createProtectionCheck(store: ProjectStore): ProtectionCheck {
  const originalPaths = store
    .listSessions()
    .flatMap((session) => store.listSources(session.id).map((source) => source.originalPath));
  const protectedKeys = new Set([...originalPaths, store.path].flatMap(getPathKeys));
  return (path) => getPathKeys(path).some((key) => protectedKeys.has(key));
}
