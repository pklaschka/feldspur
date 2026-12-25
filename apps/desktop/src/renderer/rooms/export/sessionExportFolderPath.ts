/**
 * The whole path of the folder a session is exported into, as the bar at the top shows it (`ExportFolderBar.tsx`) and
 * the check of a folder starts with it (`useExportRoomActions.ts`).
 */
import type { SessionExportOverview } from "../../../shared/api.ts";

/** The whole path of the session's folder, with the separator the parent folder uses. */
export function getSessionExportFolderPath(
  sessionExportFolder: NonNullable<SessionExportOverview["sessionExportFolder"]>,
): string {
  const { parentFolder, folderName } = sessionExportFolder;
  const separator = parentFolder.includes("\\") ? "\\" : "/";
  return `${parentFolder.replace(/[\\/]+$/, "")}${separator}${folderName}`;
}
