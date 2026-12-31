/**
 * The folder the next export of a session goes into this one time (“Einmalig in anderen Ordner ausgeben…”), instead of
 * the project's export folder. Nothing starts when it is chosen: the room “Ausgabe” first shows what the export would
 * do there (`session-export-overview.ts`). It holds until a finished export has used it up (`session-export.ts`), the
 * person goes back to the export folder, or the project closes; it is never stored in the project file.
 *
 * “Alle Einsätze ausgeben” does not know it and writes into the export folder. Meanwhile, and as long as the room says
 * how that stopped, the folder is set aside: the room is about the folder that is written.
 */
import { isSamePath } from "@feldspur/media";
import type { ProjectStore } from "@feldspur/core";
import { getSessionExportOutcome } from "./export-run.ts";
import { getProjectExportDefaults } from "./runs/project-export-defaults.ts";

/** A chosen folder. */
interface OneTimeExportFolder {
  folder: string;
  /** An export of the session into another folder runs or has stopped, and the room is about that one. */
  isSetAside: boolean;
}

/** The chosen folders by session id. */
const oneTimeExportFolders = new Map<string, OneTimeExportFolder>();

/** An export into `folder` is finished: if that was the folder for this one time, it is used up. */
export function useUpOneTimeExportFolder(sessionId: string, folder: string): void {
  const oneTimeExportFolder = oneTimeExportFolders.get(sessionId);
  if (oneTimeExportFolder && isSamePath(oneTimeExportFolder.folder, folder)) forgetOneTimeExportFolder(sessionId);
}

/** Whether a folder is the one all exports of the project go into anyway. */
export function isProjectExportFolder(store: ProjectStore, folder: string): boolean {
  const { exportFolder } = getProjectExportDefaults(store);
  return exportFolder !== null && isSamePath(folder, exportFolder);
}

/**
 * The folder the session's next export goes into this one time; null: into the export folder, also if that has been
 * changed to the very same folder since, or while the chosen folder is set aside.
 */
export function getOneTimeExportFolder(store: ProjectStore, sessionId: string): string | null {
  const oneTimeExportFolder = oneTimeExportFolders.get(sessionId);
  if (!oneTimeExportFolder || oneTimeExportFolder.isSetAside) return null;
  return isProjectExportFolder(store, oneTimeExportFolder.folder) ? null : oneTimeExportFolder.folder;
}

/** Sets the folder for the session's next export, in memory only. */
export function setOneTimeExportFolder(sessionId: string, folder: string): void {
  oneTimeExportFolders.set(sessionId, { folder, isSetAside: false });
}

/** The session's next export goes into the export folder again. */
export function forgetOneTimeExportFolder(sessionId: string): void {
  oneTimeExportFolders.delete(sessionId);
}

/** The session's folder for this one time counts again: how the export elsewhere stopped is no longer shown. */
export function takeUpOneTimeExportFolder(sessionId: string): void {
  const oneTimeExportFolder = oneTimeExportFolders.get(sessionId);
  if (oneTimeExportFolder) oneTimeExportFolder.isSetAside = false;
}

/**
 * Sets the folders for this one time of these sessions aside while an export goes into another one.
 *
 * @param targetExportFolder The folder the export goes into; a session whose chosen folder it is keeps it.
 * @returns To be called when the export is over: the folders count again, except of a session that stopped there.
 */
export function setAsideOneTimeExportFolders(sessionIds: readonly string[], targetExportFolder: string): () => void {
  for (const sessionId of sessionIds) {
    const oneTimeExportFolder = oneTimeExportFolders.get(sessionId);
    if (oneTimeExportFolder)
      oneTimeExportFolder.isSetAside = !isSamePath(oneTimeExportFolder.folder, targetExportFolder);
  }
  return () => {
    for (const sessionId of sessionIds)
      if (!hasStoppedIn(sessionId, targetExportFolder)) takeUpOneTimeExportFolder(sessionId);
  };
}

/** Forgets all of them: they belong to the project that closes. */
export function forgetOneTimeExportFolders(): void {
  oneTimeExportFolders.clear();
}

/** Whether the session's last export stopped (held, failed or cancelled) on its way into `folder`. */
function hasStoppedIn(sessionId: string, folder: string): boolean {
  const sessionExportOutcome = getSessionExportOutcome(sessionId);
  return (
    sessionExportOutcome !== null &&
    sessionExportOutcome.outcomeKind !== "written" &&
    isSamePath(sessionExportOutcome.targetExportFolder, folder)
  );
}
