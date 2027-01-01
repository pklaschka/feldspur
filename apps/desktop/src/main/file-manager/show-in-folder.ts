/**
 * Shows a file or folder in the system's file manager, selected in its folder (“Im Finder zeigen”, “Im Explorer
 * zeigen”, “Im Dateimanager zeigen”). The UI cannot ask for an arbitrary path. It sends the id of a file, asks for the
 * open project, or returns a path that it received from the main process, such as that of a backup.
 *
 * Two other modules find their paths themselves: `../export/export-path-to-fix.ts` for what stopped an export, and
 * `../ipc/export.ts` for export folders.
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
 * The paths the UI has received so far and may ask to show. They are kept until the app quits, because the UI may still
 * display an old one.
 */
const allowedPaths = new Set<string>();

/**
 * Allows the UI to show a path in the file manager. Call it where the main process sends the path to the UI, not in the
 * function that reads it, so that reading has no side effect.
 */
export function allowShowingInFolder(path: string): void {
  allowedPaths.add(path);
}

/**
 * Shows a file or folder whose path the UI received from the main process.
 *
 * @throws A bug error for any other path; `pathNotFound` if nothing exists at the path.
 */
export function showAllowedPathInFolder(path: string): void {
  if (!allowedPaths.has(path))
    throw createBugError("main/file-manager", "The UI asked to show a path that was not named to it");
  showExistingPathInFolder(path);
}

/**
 * Shows the file of the open project.
 *
 * @throws `pathNotFound` if it does not exist, for example because its drive was unplugged.
 */
export function showProjectInFolder(): void {
  showExistingPathInFolder(requireStore().path);
}

/**
 * Shows the original of a file of the session.
 *
 * @param sourceId As sent by the UI. The path is looked up in the open project.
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

/** Shows a path after checking that it exists: the system ignores a missing path without an error. */
function showExistingPathInFolder(path: string): void {
  if (!existsSync(path)) throw E.pathNotFound({ path });
  shell.showItemInFolder(path);
}
