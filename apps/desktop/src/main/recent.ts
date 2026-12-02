/**
 * Zuletzt geöffnete Projekte: eine kleine Liste im Benutzerordner der App, neueste zuerst.
 * Dazu meldet die App jede Datei dem Betriebssystem (Dock, Sprungliste, „Zuletzt verwendet“).
 *
 * Die Liste liegt beim Rechner, nicht im Projekt. `state.ts` trägt jedes geöffnete Projekt ein; die Startseite der
 * Oberfläche (`src/renderer/Recent.tsx`) liest und pflegt sie über `ipc/project.ts`.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { app } from "electron";
import type { RecentProject } from "../shared/api.ts";
import { folderOf } from "../shared/folder.ts";
import { nowIso } from "@feldspur/core/time";

const MAX = 12;
const file = () => join(app.getPath("userData"), "zuletzt-geoeffnet.json");

function read(): Omit<RecentProject, "missing" | "folder">[] {
  try {
    const list = JSON.parse(readFileSync(file(), "utf8")) as unknown;
    return Array.isArray(list)
      ? list.filter((x): x is Omit<RecentProject, "missing" | "folder"> => typeof x?.path === "string").slice(0, MAX)
      : [];
  } catch {
    return [];
  }
}

function write(list: Omit<RecentProject, "missing" | "folder">[]): void {
  try {
    mkdirSync(dirname(file()), { recursive: true });
    writeFileSync(file(), JSON.stringify(list.slice(0, MAX), null, 2));
  } catch {
    // Die Liste ist eine Bequemlichkeit; ohne sie geht alles weiter.
  }
}

/** „~“ ist unter Windows unüblich; dort bleibt der volle Pfad. */
const home = () => (process.platform === "win32" ? undefined : homedir());

/** Die Liste für die Startseite; `missing` wird bei jedem Lesen frisch geprüft. */
export function recentProjects(): RecentProject[] {
  return read().map((r) => ({ ...r, folder: folderOf(r.path, home()), missing: !existsSync(r.path) }));
}

/** Projekt an den Anfang der Liste setzen (bei jedem Öffnen oder Anlegen). */
export function rememberProject(path: string, name: string): void {
  write([{ path, name, openedAt: nowIso() }, ...read().filter((r) => r.path !== path)]);
  app.addRecentDocument(path);
}

/** Eintrag aus der Liste nehmen; die Projektdatei bleibt unberührt. Gibt die neue Liste zurück. */
export function forgetProject(path: string): RecentProject[] {
  write(read().filter((r) => r.path !== path));
  return recentProjects();
}
