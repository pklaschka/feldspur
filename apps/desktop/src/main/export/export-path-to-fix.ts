/**
 * What the person has to look at in the folder after an export stopped: a file of their own in the way, one of the
 * export that they changed, one that is open in another program, a file or folder that must not be changed. The card of the failed export and the result of “Alle
 * Einsätze ausgeben” offer to show it (“Im Finder zeigen”). The path comes from the error and the folders of the export
 * alone, never from the UI.
 */
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { shell } from "electron";
import type { FeldspurError } from "@feldspur/core/errors";

/** The folders an export was about when it stopped. */
interface StoppedExportFolders {
  /** The export folder. */
  targetExportFolder: string;
  /** The session's folder in it; null: it stopped before that was known, or was about the export folder itself. */
  sessionExportFolder: string | null;
}

/**
 * The file or folder in which the person can clear what stopped an export.
 *
 * @returns null if there is nothing to do in a folder, for example for lack of space or with a drive unplugged.
 */
export function findPathToFix(error: FeldspurError, folders: StoppedExportFolders): string | null {
  const params = error.params as Record<string, string>;
  switch (error.code) {
    case "media/export.foreignFileInFolder":
    case "media/export.changedFileInFolder":
      // The name of a copy of an original leads into a subfolder: “Originale/V-01.MP4”.
      return join(folders.targetExportFolder, params.folderName!, params.fileName!);
    case "main/project-export.foreignReadme":
      return join(params.folder!, params.name!);
    case "media/write-check.fileOpenElsewhere":
    case "media/write-check.fileWriteProtected":
    case "media/write-check.isFolder":
      return getPathOfFileNamedInError(error, params.file!, folders);
    case "media/write-check.someFileOpenElsewhere":
      return folders.sessionExportFolder ?? folders.targetExportFolder;
    case "media/write-check.noWriteAccess":
      return params.folder || folders.targetExportFolder;
    default:
      return null;
  }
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

/**
 * The path of a file that an error names only by its file name: next to the path of the cause, which may be a part
 * file.
 */
function getPathOfFileNamedInError(error: FeldspurError, fileName: string, folders: StoppedExportFolders): string {
  const causePath = getCausePath(error);
  return join(causePath ? dirname(causePath) : (folders.sessionExportFolder ?? folders.targetExportFolder), fileName);
}

/** The path of the file system error behind an error, if it says one. */
function getCausePath(error: FeldspurError): string | null {
  const { path } = (error.cause ?? {}) as NodeJS.ErrnoException;
  return typeof path === "string" && path !== "" ? path : null;
}
