/**
 * How the files that leave the computer name the place of an original: the last folder and the file name, such as
 * “Rekorder/ZOOM0004.WAV”. The whole path would give away the user name and the folders of the computer; the app
 * itself keeps showing it. Used by the companion log and the change log of an export.
 *
 * Two files need the whole path and say so in the LIESMICH (`FILE_ROLE` in `dataset.shared.ts`): the copy of the project file,
 * and the edit list, because DaVinci Resolve opens the originals from there (`fcpxml.ts`).
 */

/** Folders whose subfolders carry the name of a user (macOS, Windows, Linux). */
const USER_FOLDERS_PARENT = /^(?:users|home|benutzer)$/i;

/** A drive without a folder: “C:”. */
const WINDOWS_DRIVE = /^[a-z]:$/i;

/**
 * “/Users/mara/Feld/Rekorder/ZOOM0004.WAV” → “Rekorder/ZOOM0004.WAV”, always with “/”, also for a Windows path.
 *
 * @param originalPath The path as the project stores it, from whichever system it was collected on.
 * @returns Only the file name if it lies directly on a drive or in the user's own folder: that folder is the user name.
 */
export function formatShortOriginalPath(originalPath: string): string {
  // A path from the root by “/” is none of Windows: there “\” may be part of a name.
  const parts = originalPath.split(originalPath.startsWith("/") ? "/" : /[\\/]/).filter(Boolean);
  const fileName = parts.at(-1) ?? "";
  const folderName = parts.at(-2);
  if (!folderName || WINDOWS_DRIVE.test(folderName) || USER_FOLDERS_PARENT.test(parts.at(-3) ?? "")) return fileName;
  return `${folderName}/${fileName}`;
}
