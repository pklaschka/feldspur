/**
 * The whole path of the folder a session is exported into, as the bar at the top shows it (`ExportDirBar.tsx`) and
 * the check of a folder starts with it (`useExportRoomActions.ts`).
 */
import type { SessionExportOverview } from "../../../shared/api.ts";

/** The whole path of the session's folder, with the separator the parent folder uses. */
export function getSessionDirPath(sessionExportDir: NonNullable<SessionExportOverview["sessionExportDir"]>): string {
  const { parentDir, folderName } = sessionExportDir;
  const separator = parentDir.includes("\\") ? "\\" : "/";
  return `${parentDir.replace(/[\\/]+$/, "")}${separator}${folderName}`;
}
