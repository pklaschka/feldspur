/**
 * Recently opened projects: a small list in the app's user data folder, newest first. In addition, the app reports
 * every file to the operating system (Dock, jump list, “Recent”).
 *
 * The list belongs to the machine, not to the project. `state.ts` adds every opened project; the UI's start page
 * (`src/renderer/Recent.tsx`) reads and maintains it via `ipc/project.ts`.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { app } from "electron";
import type { RecentProject } from "../shared/api.ts";
import { formatFolder } from "../shared/folder.ts";
import { getNowIso } from "@feldspur/core/time";

const MAX = 12;
const getRecentFilePath = () => join(app.getPath("userData"), "zuletzt-geoeffnet.json");

function read(): Omit<RecentProject, "missing" | "folder">[] {
  try {
    const list = JSON.parse(readFileSync(getRecentFilePath(), "utf8")) as unknown;
    return Array.isArray(list)
      ? list.filter((x): x is Omit<RecentProject, "missing" | "folder"> => typeof x?.path === "string").slice(0, MAX)
      : [];
  } catch {
    return [];
  }
}

function write(list: Omit<RecentProject, "missing" | "folder">[]): void {
  try {
    mkdirSync(dirname(getRecentFilePath()), { recursive: true });
    writeFileSync(getRecentFilePath(), JSON.stringify(list.slice(0, MAX), null, 2));
  } catch {
    // The list is a convenience; everything keeps working without it.
  }
}

/** “~” is unusual on Windows; the full path stays there. */
const getHomeDir = () => (process.platform === "win32" ? undefined : homedir());

/** The list for the start page; `missing` is checked fresh on every read. */
export function getRecentProjects(): RecentProject[] {
  return read().map((r) => ({ ...r, folder: formatFolder(r.path, getHomeDir()), missing: !existsSync(r.path) }));
}

/** Move a project to the top of the list (on every open or create). */
export function rememberProject(path: string, name: string): void {
  write([{ path, name, openedAt: getNowIso() }, ...read().filter((r) => r.path !== path)]);
  app.addRecentDocument(path);
}

/** Remove an entry from the list; the project file stays untouched. Returns the new list. */
export function forgetProject(path: string): RecentProject[] {
  write(read().filter((r) => r.path !== path));
  return getRecentProjects();
}
