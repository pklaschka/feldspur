/**
 * Recently opened projects: a small list in the app's user data folder, newest first. In addition, the app reports
 * every file to the operating system (Dock, jump list, “Recent”).
 *
 * The list belongs to the machine, not to the project. `project-lifecycle/` adds every opened project; the UI's start page
 * (`src/renderer/project/start/Recent.tsx`) reads and maintains it via `ipc/project.ts`.
 *
 * Each entry also keeps the place where work stopped in the project (`lastPlace`, “zuletzt: 14.09. Wochenmarkt ·
 * Transkription von V-02”). It lives here, not in the project file and not in the UI's storage: the start page names it
 * for projects that are not open, which only this list can do without opening every project file (a file on a missing
 * drive, a project open on another machine); and it goes with the entry when the entry is taken off the list. The UI
 * reports each new place (`rememberLastPlace`); the session's name and day come from the open project and are refreshed
 * when the project closes (`refreshLastPlace`), so a session renamed meanwhile is named as it is now.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { app } from "electron";
import type { DiaryEntry, ProjectStore, Source } from "@feldspur/core";
import type { LastPlace, PlaceInProject, RecentProject } from "../../shared/api/index.ts";
import { formatFolder } from "../../shared/folder.ts";
import { getNowIso } from "@feldspur/core/time";
import { allowShowingInFolder } from "../file-manager/index.ts";

/** An entry as the file keeps it; folder and whether the file is there are found on reading. */
type StoredRecentProject = Omit<RecentProject, "missing" | "folder">;

/** Keep at most this many projects in the list. */
const MAX_RECENT_PROJECTS = 12;

/**
 * The list for the start page; `missing` is checked fresh on every read. Each project in it may be shown in the file
 * manager.
 */
export function getRecentProjects(): RecentProject[] {
  const storedProjects = getStoredRecentProjects();
  for (const recentProject of storedProjects) allowShowingInFolder(recentProject.path);
  return storedProjects.map((recentProject) => ({
    ...recentProject,
    folder: formatFolder(recentProject.path, getHomeFolder()),
    missing: !existsSync(recentProject.path),
  }));
}

/** Move a project to the top of the list (on every open or create); the place where work stopped stays. */
export function rememberProject(path: string, name: string): void {
  const storedProjects = getStoredRecentProjects();
  const lastPlace = storedProjects.find((recentProject) => recentProject.path === path)?.lastPlace ?? null;
  saveStoredRecentProjects([
    { path, name, openedAt: getNowIso(), lastPlace },
    ...storedProjects.filter((recentProject) => recentProject.path !== path),
  ]);
  app.addRecentDocument(path);
}

/** Remove an entry from the list; the project file stays untouched. Returns the new list. */
export function forgetProject(path: string): RecentProject[] {
  saveStoredRecentProjects(getStoredRecentProjects().filter((recentProject) => recentProject.path !== path));
  return getRecentProjects();
}

/**
 * Keeps the place the UI just opened in the open project as the place where work stopped.
 *
 * @param projectPath The project the UI reports the place for. A report that arrives after a switch of project names
 *   the previous one; it is ignored, so it cannot become the place of the project open now.
 * @param place As the UI sends it; checked here, since it comes from outside the main process.
 * @returns The list for the start page, with the place.
 */
export function rememberLastPlace(store: ProjectStore, projectPath: string, place: PlaceInProject): RecentProject[] {
  if (projectPath !== store.path) return getRecentProjects();
  const lastPlace = getLastPlace(store, place);
  if (lastPlace) setLastPlace(store.path, lastPlace);
  return getRecentProjects();
}

/**
 * Before the project closes: names its last place's session and file as they are now (renamed, moved to another day),
 * or forgets the place if the session was deleted.
 */
export function refreshLastPlace(store: ProjectStore): void {
  const lastPlace = getStoredRecentProjects().find((entry) => entry.path === store.path)?.lastPlace;
  if (lastPlace?.kind === "session") setLastPlace(store.path, getLastPlace(store, lastPlace));
}

/** “~” is unusual on Windows; the full path stays there. */
function getHomeFolder() {
  return process.platform === "win32" ? undefined : homedir();
}

/**
 * The place as the start page keeps it: a session's place with the session's name and day from the project.
 *
 * @returns null for a session that is not in the project (any more), and for anything that is not a place.
 */
function getLastPlace(store: ProjectStore, place: PlaceInProject): LastPlace | null {
  if (place?.kind === "overview") return { kind: "overview" };
  if (place?.kind === "project")
    return typeof place.projectPart === "string" ? { kind: "project", projectPart: place.projectPart } : null;
  if (place?.kind !== "session" || typeof place.room !== "string") return null;
  const session = store.listSessions().find((candidate) => candidate.id === place.sessionId);
  if (!session) return null;
  const { room } = place;
  // A file or entry deleted or moved to another session since is left out; the room stays.
  const source =
    typeof place.sourceId === "string"
      ? store.listSources(session.id).find((candidate) => candidate.id === place.sourceId)
      : undefined;
  const diaryEntry =
    typeof place.diaryEntryId === "string"
      ? store.listDiaryEntries(session.id).find((candidate) => candidate.id === place.diaryEntryId)
      : undefined;
  const labelledSource = diaryEntry ? findScanOfDiaryEntry(store, diaryEntry) : source;
  return {
    kind: "session",
    sessionId: session.id,
    room,
    ...(typeof place.task === "string" && { task: place.task }),
    sessionTitle: session.title,
    sessionPlainDateString: session.isDateUnknown ? null : session.date,
    ...(diaryEntry ? { diaryEntryId: diaryEntry.id } : source && { sourceId: source.id }),
    ...(labelledSource && { sourceLabel: labelledSource.label }),
  };
}

/** The scan a diary entry begins on, by which the start page names it; `undefined` for an entry without a scan. */
function findScanOfDiaryEntry(store: ProjectStore, diaryEntry: DiaryEntry | undefined): Source | undefined {
  const firstFrame = diaryEntry?.frames[0];
  if (!firstFrame) return undefined;
  const scanFile = store.getSource(firstFrame.sourceId);
  return scanFile.mainImageId ? store.getSource(scanFile.mainImageId) : scanFile;
}

/** Sets the place of the open project's entry; nothing happens without an entry. */
function setLastPlace(projectPath: string, lastPlace: LastPlace | null): void {
  const storedProjects = getStoredRecentProjects();
  if (!storedProjects.some((entry) => entry.path === projectPath)) return;
  saveStoredRecentProjects(
    storedProjects.map((entry) => (entry.path === projectPath ? { ...entry, lastPlace } : entry)),
  );
}

/** The list as the file holds it; empty if the file is missing or unreadable, places that are no place are dropped. */
function getStoredRecentProjects(): StoredRecentProject[] {
  try {
    const storedProjects = JSON.parse(readFileSync(getRecentFilePath(), "utf8")) as unknown;
    return Array.isArray(storedProjects)
      ? storedProjects
          .filter((entry): entry is StoredRecentProject => typeof entry?.path === "string")
          .map((entry) => ({ ...entry, lastPlace: isLastPlace(entry.lastPlace) ? entry.lastPlace : null }))
          .slice(0, MAX_RECENT_PROJECTS)
      : [];
  } catch {
    return [];
  }
}

/** The file of the list in the user data folder; its German name stays, as it is on the researchers' machines. */
function getRecentFilePath() {
  return join(app.getPath("userData"), "zuletzt-geoeffnet.json");
}

/** Writes the list to the file; a failure is ignored, as the list is a convenience. */
function saveStoredRecentProjects(storedProjects: StoredRecentProject[]): void {
  try {
    mkdirSync(dirname(getRecentFilePath()), { recursive: true });
    writeFileSync(getRecentFilePath(), JSON.stringify(storedProjects.slice(0, MAX_RECENT_PROJECTS), null, 2));
  } catch {
    // The list is a convenience; everything keeps working without it.
  }
}

/** Whether a value read from the file is a place as `getLastPlace` writes it (an older file has none). */
function isLastPlace(value: unknown): value is LastPlace {
  if (typeof value !== "object" || value === null || !("kind" in value)) return false;
  if (value.kind === "overview") return true;
  if (value.kind === "project") return "projectPart" in value && typeof value.projectPart === "string";
  const placeFields = value as Record<string, unknown>;
  return (
    value.kind === "session" &&
    ["sessionId", "room", "sessionTitle"].every((key) => typeof placeFields[key] === "string") &&
    (placeFields.sessionPlainDateString === null || typeof placeFields.sessionPlainDateString === "string") &&
    ["task", "sourceId", "diaryEntryId", "sourceLabel"].every(
      (key) => placeFields[key] === undefined || typeof placeFields[key] === "string",
    )
  );
}
