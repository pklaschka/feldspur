/**
 * “Alle Einsätze ausgeben…” (export all sessions) in the overview (issue #209, stage 7 of the overall concept #202):
 * export the chosen sessions one after another into a shared project folder, one subfolder per session as in the
 * “Ausgeben” (export) step (`runExport` in `export.ts`). On top, a LIESMICH (readme) is written with the tables across
 * all sessions, the field calendar and the list of folders, and on request also the metadata (RO-Crate) for the whole
 * project.
 *
 * Two rules keep the folder honest:
 * - A session whose export in the project folder already matches the current state and settings is not exported again.
 * - The shared LIESMICH exists only if every chosen session lies in the folder in its current state. An older one
 *   disappears at the start; if a session remains open (originals check, error, cancel), it is missing until a further
 *   run has exported everything. So it never describes a state that is not in the folder.
 *
 * Called from `ipc/export.ts`; the texts of the LIESMICH and the metadata are built by `packages/media`
 * (`project-folder.ts`, `ro-crate.ts`).
 */
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import type { WebContents } from "electron";
import type { ProjectStore } from "@feldspur/core";
import {
  log,
  getMethodsSummary,
  PROJECT_README_MARK,
  getProjectDataset,
  getProjectFileName,
  formatProjectReadmeHtml,
  createProjectRoCrateJson,
  README_NAME,
  RO_CRATE_NAME,
  toSafeName,
  type ProjectFolder,
} from "@feldspur/media";
import {
  IPC,
  type ExportChoices,
  type ProjectExportProgress,
  type ProjectExportResult,
  type ProjectExportSession,
} from "../shared/api.ts";
import { beginBatch, exportSettings, runExport } from "./export.ts";
import { getNowIso } from "@feldspur/core/time";
import { defineErrors, type ErrorsOf, state, toFeldspurError, toWire } from "@feldspur/core/errors";

const E = defineErrors("main/project-export", {
  foreignReadme: state<{ dir: string; name: string }>(),
  projectFileInFolder: state(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type ProjectExportErrors = ErrorsOf<typeof E>;

const isSamePath = (pathA: string, pathB: string) => resolve(pathA).toLowerCase() === resolve(pathB).toLowerCase();

/** Does `dir` contain the LIESMICH (readme) of a Feldspur project folder? */
function hasProjectReadme(dir: string): boolean {
  try {
    return readFileSync(join(dir, README_NAME), "utf8").slice(0, 2000).includes(PROJECT_README_MARK);
  } catch {
    return false;
  }
}

/** Name of the project folder: the project's name without characters that cause trouble in file names. */
function getProjectFolderName(store: ProjectStore): string {
  return toSafeName(store.getMeta("name") || "") || "Projekt";
}

/**
 * The project folder for a chosen folder: whoever chooses the project folder itself (it already has a Feldspur
 * LIESMICH) stays in it; otherwise it is created inside under the project's name, the same way the “Ausgeben” (export)
 * step creates a session's folder.
 */
export function resolveProjectDir(store: ProjectStore, chosen: string): string {
  return hasProjectReadme(chosen) ? chosen : join(chosen, getProjectFolderName(store));
}

/**
 * Default for the folder dialog: the folder containing the last project folder. Recognised by the sessions' exports:
 * their shared folder has a project folder LIESMICH.
 */
export function findFolderContainingLastProjectFolder(store: ProjectStore): string | undefined {
  for (const session of store.listSessions()) {
    const dir = store.getExportRecord(session.id)?.dir;
    const project = dir ? dirname(dir) : undefined;
    if (project && hasProjectReadme(project) && existsSync(dirname(project))) return dirname(project);
  }
  return undefined;
}

/** What the originals check found, in one sentence for the list. */
function formatOriginalsCheckSummary(blocking: number, warnings: number): string {
  const countWithNoun = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
  if (blocking)
    return `${countWithNoun(blocking, "Original fehlt", "Originale fehlen")} oder ${blocking === 1 ? "ist" : "sind"} nicht lesbar.`;
  return `${countWithNoun(warnings, "Original ist", "Originale sind")} verändert oder ${warnings === 1 ? "fehlt" : "fehlen"}.`;
}

/**
 * Export the sessions `sessionIds` into the project folder `dir` and, if afterwards all of them lie there in their
 * current state, write the shared LIESMICH. `accept` names sessions for which findings about the originals are
 * deliberately skipped (“Trotzdem ausgeben”, export anyway).
 */
export async function runProjectExport(
  store: ProjectStore,
  webContents: WebContents,
  sessionIds: readonly string[],
  dir: string,
  options: ExportChoices & {
    software?: string;
    softwareRef?: { version: string; url: string };
    accept?: readonly string[];
  },
): Promise<ProjectExportResult> {
  const batch = beginBatch();
  try {
    const known = new Map(store.listSessions().map((x) => [x.id, x]));
    const chosen = [...new Set(sessionIds)]
      .flatMap((id) => (known.has(id) ? [known.get(id)!] : []))
      .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
    const readmePath = join(dir, README_NAME);
    if (existsSync(readmePath) && !hasProjectReadme(dir)) throw E.foreignReadme({ dir, name: README_NAME });
    // With the originals, the project file goes once for all sessions into the top of the project folder, not into
    // every session folder: it is the same for all and would otherwise be there ten times for ten sessions.
    const projectFile = getProjectFileName(store);
    const projectPath = join(dir, projectFile);
    const projectIsOpen = isSamePath(projectPath, store.path);
    if (options.originals === true && projectIsOpen) throw E.projectFileInFolder();
    mkdirSync(dir, { recursive: true });
    log("export", `project folder ${dir}: ${chosen.length} sessions`);
    // From now on the folder changes: the old description no longer holds until the new one is written. The same goes
    // for the copy of the project file that records the state at export time.
    await rm(readmePath, { force: true });
    await rm(join(dir, RO_CRATE_NAME), { force: true });
    if (!projectIsOpen) await rm(projectPath, { force: true });

    const send = (progress: ProjectExportProgress) => {
      if (!webContents.isDestroyed()) webContents.send(IPC.projectExportProgress, progress);
    };
    /** Does the session's export lie in the project folder, and does it match the current state? */
    const isInFolder = (id: string) => {
      const exportRecord = store.getExportRecord(id);
      const summary = getMethodsSummary(store, id, exportSettings(store, id, options));
      const here = !!exportRecord && isSamePath(dirname(exportRecord.dir), dir);
      return { record: exportRecord, summary, current: here && summary.exported === "current" };
    };

    const rows: ProjectExportSession[] = [];
    for (const [index, x] of chosen.entries()) {
      const row: ProjectExportSession = { sessionId: x.id, title: x.title, date: x.date, outcome: "pending" };
      rows.push(row);
      if (batch.aborted()) continue;
      const before = isInFolder(x.id);
      if (before.summary.output.durationMs <= 0) {
        row.outcome = "empty";
        continue;
      }
      if (before.current) {
        row.outcome = "unchanged";
        row.folder = basename(before.record!.dir);
        continue;
      }
      send({ index, total: chosen.length, sessionId: x.id });
      try {
        const runResult = await runExport(store, webContents, x.id, dir, {
          ...options,
          acceptOriginals: options.accept?.includes(x.id) === true,
          projectFile: false,
        });
        if ("cancelled" in runResult) row.outcome = "cancelled";
        else if ("originals" in runResult) {
          row.outcome = "held";
          row.blocking = runResult.originals.blocking.length > 0;
          row.detail = formatOriginalsCheckSummary(
            runResult.originals.blocking.length,
            runResult.originals.warnings.length,
          );
        } else {
          row.outcome = "written";
          row.folder = basename(runResult.dir);
        }
      } catch (error) {
        row.outcome = "failed";
        row.error = toWire(toFeldspurError(error, "main/project-export"));
      }
    }
    send({ index: chosen.length, total: chosen.length, sessionId: null });

    // Check once more at the end: whoever kept working during the run may already have changed a session again. Only
    // what lies in the folder exactly like that goes into the LIESMICH.
    const inside: ProjectFolder["sessions"] = [];
    let unfinishedCount = 0;
    for (const row of rows) {
      if (row.outcome === "empty") continue;
      const now = isInFolder(row.sessionId);
      if (!now.current || !now.record) {
        unfinishedCount++;
        if (row.outcome === "written" || row.outcome === "unchanged") {
          row.outcome = "failed";
          row.detail = "Seit der Ausgabe hat sich der Einsatz geändert.";
        }
        continue;
      }
      inside.push({
        folder: basename(now.record.dir),
        numbers: now.summary,
        place: known.get(row.sessionId)?.place ?? "",
        marks: now.summary.marks,
        exportedAt: now.record.exportedAt,
        files: now.record.files,
      });
    }
    const complete = inside.length > 0 && unfinishedCount === 0 && !batch.aborted();
    const files: string[] = [];
    if (complete) {
      const folders = new Set(inside.map((x) => x.folder.toLowerCase()));
      // Folders of other sessions from earlier runs stay; the LIESMICH names them without describing them.
      const others = store
        .listSessions()
        .flatMap((session) => {
          const lastExportDir = store.getExportRecord(session.id)?.dir;
          return lastExportDir &&
            isSamePath(dirname(lastExportDir), dir) &&
            existsSync(lastExportDir) &&
            !folders.has(basename(lastExportDir).toLowerCase())
            ? [basename(lastExportDir)]
            : [];
        })
        .sort();
      if (options.originals === true) {
        // A self-consistent copy (VACUUM INTO) with the state the session folders show.
        store.backupTo(projectPath);
        files.push(projectFile);
      }
      const used = new Set(store.listSessions().flatMap((x) => store.listDevices(x.id).map((d) => d.personId)));
      const folder: ProjectFolder = {
        name: store.getMeta("name") || "Projekt",
        dataset: getProjectDataset(store),
        researchers: store.listPersons().flatMap((p) => (used.has(p.id) ? [p.name] : [])),
        sessions: inside,
        roCrate: options.roCrate === true,
        software: options.software,
        others,
        ...(options.originals === true ? { projectFile } : {}),
      };
      await writeFile(readmePath, formatProjectReadmeHtml(folder), "utf8");
      files.push(README_NAME);
      if (folder.roCrate) {
        await writeFile(
          join(dir, RO_CRATE_NAME),
          createProjectRoCrateJson(folder, { exportedAt: getNowIso(), software: options.softwareRef }),
          "utf8",
        );
        files.push(RO_CRATE_NAME);
      }
      log("export", `project folder done: ${inside.length} sessions, ${files.join(", ")}`);
    }
    return { dir, sessions: rows, complete, files, cancelled: batch.aborted() };
  } finally {
    batch.end();
  }
}
