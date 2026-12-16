/**
 * IPC calls for the project: open and create, undo and history, project overview, backups, citing, clipboard.
 *
 * Counterparts in the UI (`apps/desktop/src/renderer/`): start page and project switch (`App.tsx`, `Recent.tsx`), undo
 * (`app/history.tsx`), change log (`ChangeLog.tsx`), overview (`Overview.tsx`, `overview/`), the dialogs “Sicherungen”
 * (backups, `Backups.tsx`) and “Feldspur zitieren” (cite Feldspur, `CitationDialog.tsx`).
 */
import { existsSync, mkdirSync, statSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { clipboard, ClipboardItem, dialog, shell } from "electron";
import {
  getBackupDir,
  checkProjectFile,
  copyProjectFile,
  getBackups,
  getNextBackupPath,
  formatFileStamp,
  getComputerClockPlainDateTime,
  type TouchedRow,
} from "@feldspur/core";
import { createFieldCalendarSvg, getProjectDataset, setProjectDataset, type CalendarDay } from "@feldspur/media";
import type { DatasetInfo, ProjectStore } from "@feldspur/core";
import { handle } from "./handle.ts";
import {
  IPC,
  type AppMenu,
  type HistoryResult,
  type HistoryTarget,
  type SessionView,
  type TextEdit,
  TEXT_EDITS,
} from "../../shared/api.ts";
import { formatChangeLogCsv } from "../changelog.ts";
import { setAppMenu } from "../menu.ts";
import { exportRunning, getProjectOverview } from "../export.ts";
import { getSessionView } from "../view.ts";
import { handleUndoableChange } from "./undoable.ts";
import { forgetProject, getRecentProjects } from "../recent.ts";
import { cancelCitationLookup, getCitationInfo, lookupCitationDoi } from "../citation.ts";
import { isCitationLink } from "../../shared/citation.ts";
import {
  autoBackup,
  getBindingOptions,
  getCurrentStore,
  getLastFailedPath,
  openStore,
  getParentWindow,
  getProjectInfo,
  requireProjectInfo,
  requireStore,
  requireStillOpen,
} from "../state.ts";
import { getNowIso } from "@feldspur/core/time";
import { busy, defineErrors, type ErrorsOf, input, missing, outside } from "@feldspur/core/errors";

const E = defineErrors("main/ipc/project", {
  projectNotFound: missing<{ path: string }>(),
  backupUnreadable: outside<{ problem: string }>(),
  copyWouldReplaceProject: input(),
  copyNeedsOtherName: input(),
  openDuringExport: busy(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type ProjectIpcErrors = ErrorsOf<typeof E>;

/** Run undo/redo and assemble the result for the UI. */
function stepThroughHistory(redo: boolean, sessionId: string | null): HistoryResult {
  const store = requireStore();
  const label = redo ? store.history.redo() : store.history.undo();
  const alive = sessionId && store.listSessions().some((x) => x.id === sessionId);
  const sessionView = alive ? getSessionView(store, sessionId) : null;
  return {
    label,
    project: requireProjectInfo(),
    sessionView,
    target: label && sessionView ? findHistoryTarget(store.history.lastTouched(), sessionView) : null,
  };
}

/** The first changed row that can be shown in the UI (transcript, note, diary, source). */
function findHistoryTarget(rows: TouchedRow[], sessionView: SessionView): HistoryTarget | null {
  const known = new Set(sessionView.sources.map((r) => r.id));
  const toStringOrNull = (value: unknown) => (typeof value === "string" ? value : null);
  for (const { table, row } of rows) {
    const sourceId = toStringOrNull(row.source_id);
    if (table === "transcript_lines" && sourceId && known.has(sourceId))
      return { kind: "line", sourceId, atMediaMs: Number(row.at_media_ms) };
    if (table === "source_notes" && sourceId && known.has(sourceId))
      return { kind: "note", sourceId, atMediaMs: row.from_media_ms == null ? undefined : Number(row.from_media_ms) };
    if (table === "diary_entries") {
      let regions: { sourceId?: string }[] = [];
      try {
        regions = JSON.parse(String(row.regions)) as { sourceId?: string }[];
      } catch {
        // Without readable areas there is nothing to show.
      }
      const sid = regions[0]?.sourceId;
      const entryId = toStringOrNull(row.id);
      if (sid && entryId && known.has(sid)) return { kind: "diary", entryId, sourceId: sid };
    }
  }
  // Otherwise the source concerned (time evidence, anchors, episode adjustments, the source itself).
  for (const { table, row } of rows) {
    const sid =
      table === "sources" ? toStringOrNull(row.id) : (toStringOrNull(row.source_id) ?? toStringOrNull(row.a_source_id));
    if (sid && known.has(sid)) return { kind: "source", sourceId: sid };
  }
  return null;
}

export function registerProjectIpc(): void {
  // Undo, redo and the permanent change log.
  handle(IPC.undo, (_e, sessionId: string | null) => stepThroughHistory(false, sessionId));
  handle(IPC.redo, (_e, sessionId: string | null) => stepThroughHistory(true, sessionId));

  handle(IPC.historyState, () => getCurrentStore()?.history.state() ?? { undo: null, redo: null, serial: 0 });
  handle(
    IPC.changeLog,
    (_e, opts: { limit?: number; before?: number }) => getCurrentStore()?.history.changeLog(opts) ?? [],
  );
  handle(IPC.exportChangeLog, async () => {
    const store = requireStore();
    const info = requireProjectInfo();
    const dialogResult = await dialog.showSaveDialog(getParentWindow(), {
      title: "Änderungsprotokoll speichern",
      defaultPath: join(dirname(info.path), `${basename(info.path, ".feldspur")}_Aenderungsprotokoll.csv`),
      filters: [{ name: "CSV", extensions: ["csv"] }],
    });
    if (dialogResult.canceled || !dialogResult.filePath) return null;
    await writeFile(dialogResult.filePath, formatChangeLogCsv(requireStillOpen(store).history), "utf8");
    return dialogResult.filePath;
  });
  handle(IPC.currentProject, () => getProjectInfo());

  handle(IPC.newProject, async () => {
    const dialogResult = await dialog.showSaveDialog(getParentWindow(), {
      title: "Neues Feldspur-Projekt",
      defaultPath: "Feldforschung.feldspur",
      filters: [{ name: "Feldspur-Projekt", extensions: ["feldspur"] }],
    });
    if (dialogResult.canceled || !dialogResult.filePath) return null;
    const path = dialogResult.filePath.endsWith(".feldspur")
      ? dialogResult.filePath
      : `${dialogResult.filePath}.feldspur`;
    return openStore(path, !existsSync(path));
  });

  handle(IPC.openProject, async () => {
    const dialogResult = await dialog.showOpenDialog(getParentWindow(), {
      title: "Feldspur-Projekt öffnen",
      properties: ["openFile"],
      filters: [{ name: "Feldspur-Projekt", extensions: ["feldspur"] }],
    });
    const path = dialogResult.filePaths[0];
    return dialogResult.canceled || !path ? null : openStore(path, false);
  });

  handle(IPC.recentProjects, () => getRecentProjects());
  handle(IPC.openRecent, (_event, path: string) => {
    if (!existsSync(path)) throw E.projectNotFound({ path });
    return openStore(path, false);
  });
  handle(IPC.forgetRecent, (_e, path: string) => forgetProject(path));

  handle(IPC.projectOverview, () => {
    const store = requireStore();
    return {
      sessions: getProjectOverview(store),
      citation: getCitationInfo(),
      dataset: getProjectDataset(store),
      researchers: getProjectResearchers(store),
    };
  });
  // Apply to the whole project and are stored in the project file: an undo step (issue #206).
  handleUndoableChange(IPC.setProjectDataset, "Angaben zum Datensatz geändert", (_e, dataset: DatasetInfo) =>
    setProjectDataset(requireStore(), dataset),
  );
  handle(IPC.saveFieldCalendar, async (_event, days: CalendarDay[]) => {
    if (!Array.isArray(days) || !days.length) return null;
    const info = requireProjectInfo();
    const dialogResult = await dialog.showSaveDialog(getParentWindow(), {
      title: "Feldkalender speichern",
      defaultPath: join(dirname(info.path), `${basename(info.path, ".feldspur")}_Feldkalender.svg`),
      filters: [{ name: "SVG-Grafik", extensions: ["svg"] }],
    });
    if (dialogResult.canceled || !dialogResult.filePath) return null;
    await writeFile(dialogResult.filePath, createFieldCalendarSvg(days), "utf8");
    return dialogResult.filePath;
  });

  // Sicherungen, „Feldspur zitieren“, Zwischenablage.
  handle(IPC.backups, () => autoBackup.overview());
  handle(IPC.citationInfo, () => getCitationInfo());
  handle(IPC.lookupCitationDoi, () => lookupCitationDoi());
  handle(IPC.cancelCitationLookup, () => cancelCitationLookup());
  handle(IPC.copyText, (_e, text: string) => clipboard.writeText(String(text)));
  handle(IPC.copyTable, (_e, html: string, text: string) =>
    clipboard.write([new ClipboardItem({ "text/html": String(html), "text/plain": String(text) })]),
  );
  handle(IPC.openCitationLink, async (_event, url: string) => {
    if (isCitationLink(String(url))) await shell.openExternal(String(url));
  });
  // Application menu: built by the UI from its commands (`renderer/shell/menu.ts`).
  handle(IPC.setMenu, (_e, menus: AppMenu[]) => setAppMenu(menus));
  // Sent by the UI, so checked against the list like the menu's roles: anything else does nothing.
  handle(IPC.editText, (event, action: TextEdit) => {
    if (!Object.hasOwn(TEXT_EDITS, action)) return;
    if (action === "redo") event.sender.redo();
    else event.sender.undo();
  });
  handle(IPC.createBackup, async () => {
    const store = requireStore();
    const dir = getBackupDir(store.path);
    mkdirSync(dir, { recursive: true });
    const dialogResult = await dialog.showSaveDialog(getParentWindow(), {
      title: "Sicherung erstellen",
      defaultPath: getNextBackupPath(store.path, "manual"),
      filters: [{ name: "Feldspur-Projekt", extensions: ["feldspur"] }],
    });
    if (dialogResult.canceled || !dialogResult.filePath) return null;
    const dest = dialogResult.filePath.endsWith(".feldspur")
      ? dialogResult.filePath
      : `${dialogResult.filePath}.feldspur`;
    requireStillOpen(store).backupTo(dest);
    return dest;
  });
  handle(IPC.openBackupCopy, async (_event, given?: string) => {
    let source = given;
    if (!source) {
      const near = getLastFailedPath() ?? getCurrentStore()?.path;
      const dir = near ? getBackupDir(near) : undefined;
      const dialogResult = await dialog.showOpenDialog(getParentWindow(), {
        title: "Sicherung als Kopie öffnen",
        defaultPath: dir && existsSync(dir) ? dir : near ? dirname(near) : undefined,
        properties: ["openFile"],
        filters: [{ name: "Feldspur-Projekt", extensions: ["feldspur"] }],
      });
      source = dialogResult.filePaths[0];
      if (dialogResult.canceled || !source) return null;
    }
    const projectFileCheck = checkProjectFile(source, getBindingOptions());
    if (!projectFileCheck.ok) throw E.backupUnreadable({ problem: projectFileCheck.problem });
    // Suggestion: next to the original (if known), with the backup's timestamp in the name.
    const original = getLastFailedPath() ?? getCurrentStore()?.path;
    const listed = original ? getBackups(original).find((b) => b.path === source) : undefined;
    const stamp = formatFileStamp(
      getComputerClockPlainDateTime(
        listed ? Temporal.Instant.from(listed.createdAt).epochMilliseconds : statSync(source).mtimeMs,
      ),
    );
    const base = (original ? basename(original) : basename(source))
      .replace(/\.feldspur$/i, "")
      .replace(/_\d{4}-\d\d-\d\d_.*$/, "");
    const dialogResult = await dialog.showSaveDialog(getParentWindow(), {
      title: "Wiederhergestellte Kopie speichern unter",
      defaultPath: join(original ? dirname(original) : dirname(dirname(source)), `${base} (Stand ${stamp}).feldspur`),
      filters: [{ name: "Feldspur-Projekt", extensions: ["feldspur"] }],
    });
    if (dialogResult.canceled || !dialogResult.filePath) return null;
    const dest = dialogResult.filePath.endsWith(".feldspur")
      ? dialogResult.filePath
      : `${dialogResult.filePath}.feldspur`;
    const openPath = getCurrentStore()?.path;
    if (openPath && resolve(dest) === resolve(openPath)) throw E.copyWouldReplaceProject();
    if (resolve(dest) === resolve(source)) throw E.copyNeedsOtherName();
    if (exportRunning()) throw E.openDuringExport();
    copyProjectFile(source, dest, getBindingOptions());
    // `fresh`: the copy is its own state; an automatic backup right on opening would be pointless.
    const info = openStore(dest, false, true);
    // Where the copy came from is stored in the project file and as a step in the change log.
    const store = requireStore();
    store.history.record("Aus Sicherung wiederhergestellt", () => {
      store.setMeta("restored_from", basename(source));
      store.setMeta("restored_at", getNowIso());
    });
    store.history.clear();
    return info;
  });
  handle(IPC.showBackupFolder, async () => {
    const dir = getBackupDir(requireStore().path);
    mkdirSync(dir, { recursive: true });
    await shell.openPath(dir);
  });
}

/** Researchers at the devices of all sessions, in the order of the persons: default for “Urheber*innen” (creators). */
function getProjectResearchers(store: ProjectStore): string[] {
  const used = new Set(store.listSessions().flatMap((x) => store.listDevices(x.id).map((d) => d.personId)));
  return store.listPersons().flatMap((p) => (used.has(p.id) ? [p.name] : []));
}
