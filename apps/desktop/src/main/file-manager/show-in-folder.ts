/**
 * Showing a file or folder of the project marked in the system's file manager (“Im Finder zeigen”, “Im Explorer
 * zeigen”, “Im Dateimanager zeigen”). The UI never decides on a path: it names a file of the session by its id, means
 * the open project itself, or passes back a path the main process has named to it, such as a backup in the list or the
 * field calendar just saved.
 *
 * What stopped an export is found in the export's outcome (`../export/export-path-to-fix.ts`), and the folders of
 * exports are looked up in the project (`../ipc/export.ts`).
 */
import { existsSync } from "node:fs";
import { dirname } from "node:path";
import { shell } from "electron";
import { createBugError, defineErrors, defineMissingError, type ErrorsOf } from "@feldspur/core/errors";
import { requireStore } from "../open-project.ts";

const E = defineErrors("main/file-manager", {
  pathNotFound: defineMissingError<{ path: string }>(),
  originalNotFound: defineMissingError<{ label: string; path: string }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type FileManagerErrors = ErrorsOf<typeof E>;

/**
 * The paths named to the UI so far, as they were named. They stay until the app quits: a path the UI was told once may
 * still be on the screen. A list read again names the same paths, so the set grows only with what is new.
 */
const allowedPaths = new Set<string>();

/**
 * Notes a path the UI is about to be told, so that it may ask to see it in the file manager. Called where the main
 * process answers the UI, so a function that only reads a list has no side effect.
 */
export function allowShowingInFolder(path: string): void {
  allowedPaths.add(path);
}

/**
 * Shows a file or folder the main process has named to the UI.
 *
 * @throws A bug error for any other path; `pathNotFound` if there is nothing at the path any more.
 */
export function showAllowedPathInFolder(path: string): void {
  if (!allowedPaths.has(path))
    throw createBugError("main/file-manager", "The UI asked to show a path that was not named to it");
  showExistingPathInFolder(path);
}

/**
 * Shows the file of the open project.
 *
 * @throws `pathNotFound` if it is no longer there, for example because its drive was unplugged.
 */
export function showProjectInFolder(): void {
  showExistingPathInFolder(requireStore().path);
}

/**
 * Shows the original of a file of the session.
 *
 * @param sourceId As the UI sends it; the path comes from the open project alone.
 * @throws The store's `notFound` for an id that is not in the open project; `originalNotFound` if the original is not
 *   where the project expects it.
 */
export function showSourceInFolder(sourceId: string): void {
  const { label, originalPath } = requireStore().getSource(sourceId);
  if (!existsSync(originalPath)) throw E.originalNotFound({ label, path: originalPath });
  shell.showItemInFolder(originalPath);
}

/**
 * Shows a file or folder marked in the file manager. If it is gone meanwhile (the person has moved it already), its
 * folder opens instead.
 *
 * @returns Whether anything was shown.
 */
export async function showPathInFileManager(path: string): Promise<boolean> {
  if (existsSync(path)) {
    shell.showItemInFolder(path);
    return true;
  }
  const folder = dirname(path);
  return existsSync(folder) && (await shell.openPath(folder)) === "";
}

/** Shows a path if something is there: the system says nothing and does nothing for a path without a file. */
function showExistingPathInFolder(path: string): void {
  if (!existsSync(path)) throw E.pathNotFound({ path });
  shell.showItemInFolder(path);
}
