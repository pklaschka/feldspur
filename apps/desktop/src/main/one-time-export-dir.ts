/**
 * The folder the next export of a session goes into this one time (“Einmalig in anderen Ordner ausgeben…”), instead of
 * the project's export folder. Nothing starts when it is chosen: the room “Ausgabe” first shows what the export would do
 * there (`session-export-overview.ts`). It holds until a finished export has used it up (`export.ts`), the person goes
 * back to the export folder, or the project closes; it is never stored in the project file.
 *
 * “Alle Einsätze ausgeben” does not know it and writes into the export folder. Meanwhile, and as long as the room says
 * how that stopped, the folder is set aside: the room is about the folder that is written.
 */
import { isSamePath } from "@feldspur/media";
import type { ProjectStore } from "@feldspur/core";
import { getSessionExportOutcome } from "./export-run.ts";
import { getProjectExportDefaults } from "./project-export-defaults.ts";

/** A chosen folder. */
interface OneTimeExportDir {
  dir: string;
  /** An export of the session into another folder runs or has stopped, and the room is about that one. */
  isSetAside: boolean;
}

/** The chosen folders by session id. */
const oneTimeExportDirs = new Map<string, OneTimeExportDir>();

/** Whether a folder is the one all exports of the project go into anyway. */
export function isProjectExportDir(store: ProjectStore, dir: string): boolean {
  const { exportDir } = getProjectExportDefaults(store);
  return exportDir !== null && isSamePath(dir, exportDir);
}

/**
 * The folder the session's next export goes into this one time; null: into the export folder, also if that has been
 * changed to the very same folder since, or while the chosen folder is set aside.
 */
export function getOneTimeExportDir(store: ProjectStore, sessionId: string): string | null {
  const oneTimeExportDir = oneTimeExportDirs.get(sessionId);
  if (!oneTimeExportDir || oneTimeExportDir.isSetAside) return null;
  return isProjectExportDir(store, oneTimeExportDir.dir) ? null : oneTimeExportDir.dir;
}

/** Keeps the folder for the session's next export. */
export function keepOneTimeExportDir(sessionId: string, dir: string): void {
  oneTimeExportDirs.set(sessionId, { dir, isSetAside: false });
}

/** The session's next export goes into the export folder again. */
export function forgetOneTimeExportDir(sessionId: string): void {
  oneTimeExportDirs.delete(sessionId);
}

/** An export into `dir` is finished: if that was the folder for this one time, it is used up. */
export function useUpOneTimeExportDir(sessionId: string, dir: string): void {
  const oneTimeExportDir = oneTimeExportDirs.get(sessionId);
  if (oneTimeExportDir && isSamePath(oneTimeExportDir.dir, dir)) forgetOneTimeExportDir(sessionId);
}

/** The session's folder for this one time counts again: how the export elsewhere stopped is no longer shown. */
export function takeUpOneTimeExportDir(sessionId: string): void {
  const oneTimeExportDir = oneTimeExportDirs.get(sessionId);
  if (oneTimeExportDir) oneTimeExportDir.isSetAside = false;
}

/** Whether the session's last export stopped (held, failed or cancelled) on its way into `dir`. */
function hasStoppedIn(sessionId: string, dir: string): boolean {
  const sessionExportOutcome = getSessionExportOutcome(sessionId);
  return (
    sessionExportOutcome !== null &&
    sessionExportOutcome.kind !== "written" &&
    isSamePath(sessionExportOutcome.targetExportDir, dir)
  );
}

/**
 * Sets the folders for this one time of these sessions aside while an export goes into another one.
 *
 * @param targetExportDir The folder the export goes into; a session whose chosen folder it is keeps it.
 * @returns To be called when the export is over: the folders count again, except of a session that stopped there.
 */
export function setAsideOneTimeExportDirs(sessionIds: readonly string[], targetExportDir: string): () => void {
  for (const sessionId of sessionIds) {
    const oneTimeExportDir = oneTimeExportDirs.get(sessionId);
    if (oneTimeExportDir) oneTimeExportDir.isSetAside = !isSamePath(oneTimeExportDir.dir, targetExportDir);
  }
  return () => {
    for (const sessionId of sessionIds)
      if (!hasStoppedIn(sessionId, targetExportDir)) takeUpOneTimeExportDir(sessionId);
  };
}

/** Forgets all of them: they belong to the project that closes. */
export function forgetOneTimeExportDirs(): void {
  oneTimeExportDirs.clear();
}
