/**
 * The whole path of the folder a session is exported into, as the bar at the top shows it (`ExportFolderBar.tsx`) and
 * the check of a folder starts with it (`useExportRoomActions.ts`).
 */
import type { SessionExportOverview } from "../../../../shared/api/index.ts";

/**
 * The whole path of the session's folder, with the separator the parent folder uses; the parent folder alone while the
 * session's folder has no name yet, for want of a date.
 */
export function getSessionExportFolderPath(
  sessionExportFolder: NonNullable<SessionExportOverview["sessionExportFolder"]>,
): string {
  const { parentFolder, folderName } = sessionExportFolder;
  const separator = parentFolder.includes("\\") ? "\\" : "/";
  const parentFolderPath = parentFolder.replace(/[\\/]+$/, "");
  return folderName === null ? parentFolderPath : `${parentFolderPath}${separator}${folderName}`;
}
