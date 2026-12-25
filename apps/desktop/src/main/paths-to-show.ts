/**
 * The files and folders the UI may ask to see in the file manager (`showInFolder`): only those the main process itself
 * has named to it, such as the field calendar just saved or the earlier folder of a session's export. The UI passes
 * such a path back as it got it; a path of its own is never shown.
 *
 * What stopped an export has its own way and needs no entry here (`export-path-to-fix.ts`), and the folders of exports
 * are looked up in the project (`ipc/export.ts`).
 */
import { shell } from "electron";
import { createBugError } from "@feldspur/core/errors";

/** The paths named to the UI so far, as they were named. They stay until the app quits; there are only a few. */
const pathsToShow = new Set<string>();

/** Notes a path the UI is about to be told, so that it may ask to see it in the file manager. */
export function allowShowingInFolder(path: string): void {
  pathsToShow.add(path);
}

/**
 * Shows a file or folder marked in the file manager.
 *
 * @throws A bug error for a path the main process has not named to the UI.
 */
export function showAllowedPathInFolder(path: string): void {
  if (!pathsToShow.has(path))
    throw createBugError("main/paths-to-show", "The UI asked to show a path that was not named to it");
  shell.showItemInFolder(path);
}
