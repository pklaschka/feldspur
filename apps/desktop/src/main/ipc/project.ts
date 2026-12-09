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
  backupDir,
  checkProjectFile,
  copyProjectFile,
  listBackups,
  nextBackupPath,
  fileStamp,
  systemLocal,
  type TouchedRow,
} from "@feldspur/core";
import { fieldCalendarSvg, projectDataset, setProjectDataset, type CalendarDay } from "@feldspur/media";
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
import { changeLogCsv } from "../changelog.ts";
import { setAppMenu } from "../menu.ts";
import { exportRunning, projectOverview } from "../export.ts";
import { buildSessionView } from "../view.ts";
import { undoable } from "./undoable.ts";
import { forgetProject, recentProjects } from "../recent.ts";
import { cancelCitationLookup, citationInfo, lookupCitationDoi } from "../citation.ts";
import { isCitationLink } from "../../shared/citation.ts";
import {
  autoBackup,
  bindingOpts,
  currentStore,
  lastFailedPath,
  openStore,
  parentWindow,
  projectInfo,
  requireStore,
  stillOpen,
} from "../state.ts";
import { nowIso } from "@feldspur/core/time";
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
function historyStep(redo: boolean, sessionId: string | null): HistoryResult {
  const s = requireStore();
  const label = redo ? s.history.redo() : s.history.undo();
  const alive = sessionId && s.listSessions().some((x) => x.id === sessionId);
  const view = alive ? buildSessionView(s, sessionId) : null;
  return {
    label,
    project: projectInfo()!,
    view,
    target: label && view ? historyTarget(s.history.lastTouched(), view) : null,
  };
}

/** The first changed row that can be shown in the UI (transcript, note, diary, source). */
function historyTarget(rows: TouchedRow[], view: SessionView): HistoryTarget | null {
  const known = new Set(view.rows.map((r) => r.id));
  const str = (v: unknown) => (typeof v === "string" ? v : null);
  for (const { table, row } of rows) {
    const sourceId = str(row.source_id);
    if (table === "transcript_lines" && sourceId && known.has(sourceId))
      return { kind: "line", sourceId, atMs: Number(row.at_ms) };
    if (table === "source_notes" && sourceId && known.has(sourceId))
      return { kind: "note", sourceId, atMs: row.from_ms == null ? undefined : Number(row.from_ms) };
    if (table === "diary_entries") {
      let regions: { sourceId?: string }[] = [];
      try {
        regions = JSON.parse(String(row.regions)) as { sourceId?: string }[];
      } catch {
        // Without readable areas there is nothing to show.
      }
      const sid = regions[0]?.sourceId;
      const entryId = str(row.id);
      if (sid && entryId && known.has(sid)) return { kind: "diary", entryId, sourceId: sid };
    }
  }
  // Otherwise the source concerned (time evidence, anchors, episode adjustments, the source itself).
  for (const { table, row } of rows) {
    const sid = table === "sources" ? str(row.id) : (str(row.source_id) ?? str(row.a_source_id));
    if (sid && known.has(sid)) return { kind: "source", sourceId: sid };
  }
  return null;
}

export function registerProjectIpc(): void {
  // Undo, redo and the permanent change log.
  handle(IPC.undo, (_e, sessionId: string | null) => historyStep(false, sessionId));
  handle(IPC.redo, (_e, sessionId: string | null) => historyStep(true, sessionId));

  handle(IPC.historyState, () => currentStore()?.history.state() ?? { undo: null, redo: null, serial: 0 });
  handle(
    IPC.changeLog,
    (_e, opts: { limit?: number; before?: number }) => currentStore()?.history.changeLog(opts) ?? [],
  );
  handle(IPC.exportChangeLog, async () => {
    const s = requireStore();
    const info = projectInfo()!;
    const r = await dialog.showSaveDialog(parentWindow(), {
      title: "Änderungsprotokoll speichern",
      defaultPath: join(dirname(info.path), `${basename(info.path, ".feldspur")}_Aenderungsprotokoll.csv`),
      filters: [{ name: "CSV", extensions: ["csv"] }],
    });
    if (r.canceled || !r.filePath) return null;
    await writeFile(r.filePath, changeLogCsv(stillOpen(s).history), "utf8");
    return r.filePath;
  });
  handle(IPC.currentProject, () => projectInfo());

  handle(IPC.newProject, async () => {
    const r = await dialog.showSaveDialog(parentWindow(), {
      title: "Neues Feldspur-Projekt",
      defaultPath: "Feldforschung.feldspur",
      filters: [{ name: "Feldspur-Projekt", extensions: ["feldspur"] }],
    });
    if (r.canceled || !r.filePath) return null;
    const path = r.filePath.endsWith(".feldspur") ? r.filePath : `${r.filePath}.feldspur`;
    return openStore(path, !existsSync(path));
  });

  handle(IPC.openProject, async () => {
    const r = await dialog.showOpenDialog(parentWindow(), {
      title: "Feldspur-Projekt öffnen",
      properties: ["openFile"],
      filters: [{ name: "Feldspur-Projekt", extensions: ["feldspur"] }],
    });
    const path = r.filePaths[0];
    return r.canceled || !path ? null : openStore(path, false);
  });

  handle(IPC.recentProjects, () => recentProjects());
  handle(IPC.openRecent, (_e, path: string) => {
    if (!existsSync(path)) throw E.projectNotFound({ path });
    return openStore(path, false);
  });
  handle(IPC.forgetRecent, (_e, path: string) => forgetProject(path));

  handle(IPC.projectOverview, () => {
    const s = requireStore();
    return {
      sessions: projectOverview(s),
      citation: citationInfo(),
      dataset: projectDataset(s),
      researchers: projectResearchers(s),
    };
  });
  // Apply to the whole project and are stored in the project file: an undo step (issue #206).
  undoable(IPC.setProjectDataset, "Angaben zum Datensatz geändert", (_e, dataset: DatasetInfo) =>
    setProjectDataset(requireStore(), dataset),
  );
  handle(IPC.saveFieldCalendar, async (_e, days: CalendarDay[]) => {
    if (!Array.isArray(days) || !days.length) return null;
    const info = projectInfo()!;
    const r = await dialog.showSaveDialog(parentWindow(), {
      title: "Feldkalender speichern",
      defaultPath: join(dirname(info.path), `${basename(info.path, ".feldspur")}_Feldkalender.svg`),
      filters: [{ name: "SVG-Grafik", extensions: ["svg"] }],
    });
    if (r.canceled || !r.filePath) return null;
    await writeFile(r.filePath, fieldCalendarSvg(days), "utf8");
    return r.filePath;
  });

  // Sicherungen, „Feldspur zitieren“, Zwischenablage.
  handle(IPC.backups, () => autoBackup.overview());
  handle(IPC.citationInfo, () => citationInfo());
  handle(IPC.lookupCitationDoi, () => lookupCitationDoi());
  handle(IPC.cancelCitationLookup, () => cancelCitationLookup());
  handle(IPC.copyText, (_e, text: string) => clipboard.writeText(String(text)));
  handle(IPC.copyTable, (_e, html: string, text: string) =>
    clipboard.write([new ClipboardItem({ "text/html": String(html), "text/plain": String(text) })]),
  );
  handle(IPC.openCitationLink, async (_e, url: string) => {
    if (isCitationLink(String(url))) await shell.openExternal(String(url));
  });
  // Application menu: built by the UI from its commands (`renderer/shell/menu.ts`).
  handle(IPC.setMenu, (_e, menus: AppMenu[]) => setAppMenu(menus));
  // Sent by the UI, so checked against the list like the menu's roles: anything else does nothing.
  handle(IPC.editText, (e, action: TextEdit) => {
    if (!Object.hasOwn(TEXT_EDITS, action)) return;
    if (action === "redo") e.sender.redo();
    else e.sender.undo();
  });
  handle(IPC.createBackup, async () => {
    const s = requireStore();
    const dir = backupDir(s.path);
    mkdirSync(dir, { recursive: true });
    const r = await dialog.showSaveDialog(parentWindow(), {
      title: "Sicherung erstellen",
      defaultPath: nextBackupPath(s.path, "manual"),
      filters: [{ name: "Feldspur-Projekt", extensions: ["feldspur"] }],
    });
    if (r.canceled || !r.filePath) return null;
    const dest = r.filePath.endsWith(".feldspur") ? r.filePath : `${r.filePath}.feldspur`;
    stillOpen(s).backupTo(dest);
    return dest;
  });
  handle(IPC.openBackupCopy, async (_e, given?: string) => {
    let src = given;
    if (!src) {
      const near = lastFailedPath() ?? currentStore()?.path;
      const dir = near ? backupDir(near) : undefined;
      const r = await dialog.showOpenDialog(parentWindow(), {
        title: "Sicherung als Kopie öffnen",
        defaultPath: dir && existsSync(dir) ? dir : near ? dirname(near) : undefined,
        properties: ["openFile"],
        filters: [{ name: "Feldspur-Projekt", extensions: ["feldspur"] }],
      });
      src = r.filePaths[0];
      if (r.canceled || !src) return null;
    }
    const check = checkProjectFile(src, bindingOpts());
    if (!check.ok) throw E.backupUnreadable({ problem: check.problem });
    // Suggestion: next to the original (if known), with the backup's timestamp in the name.
    const original = lastFailedPath() ?? currentStore()?.path;
    const listed = original ? listBackups(original).find((b) => b.path === src) : undefined;
    const stamp = fileStamp(
      systemLocal(listed ? Temporal.Instant.from(listed.createdAt).epochMilliseconds : statSync(src).mtimeMs),
    );
    const base = (original ? basename(original) : basename(src))
      .replace(/\.feldspur$/i, "")
      .replace(/_\d{4}-\d\d-\d\d_.*$/, "");
    const r = await dialog.showSaveDialog(parentWindow(), {
      title: "Wiederhergestellte Kopie speichern unter",
      defaultPath: join(original ? dirname(original) : dirname(dirname(src)), `${base} (Stand ${stamp}).feldspur`),
      filters: [{ name: "Feldspur-Projekt", extensions: ["feldspur"] }],
    });
    if (r.canceled || !r.filePath) return null;
    const dest = r.filePath.endsWith(".feldspur") ? r.filePath : `${r.filePath}.feldspur`;
    const openPath = currentStore()?.path;
    if (openPath && resolve(dest) === resolve(openPath)) throw E.copyWouldReplaceProject();
    if (resolve(dest) === resolve(src)) throw E.copyNeedsOtherName();
    if (exportRunning()) throw E.openDuringExport();
    copyProjectFile(src, dest, bindingOpts());
    // `fresh`: the copy is its own state; an automatic backup right on opening would be pointless.
    const info = openStore(dest, false, true);
    // Where the copy came from is stored in the project file and as a step in the change log.
    const s = requireStore();
    s.history.record("Aus Sicherung wiederhergestellt", () => {
      s.setMeta("restored_from", basename(src));
      s.setMeta("restored_at", nowIso());
    });
    s.history.clear();
    return info;
  });
  handle(IPC.showBackupFolder, async () => {
    const dir = backupDir(requireStore().path);
    mkdirSync(dir, { recursive: true });
    await shell.openPath(dir);
  });
}

/** Researchers at the devices of all sessions, in the order of the persons: default for “Urheber*innen” (creators). */
function projectResearchers(s: ProjectStore): string[] {
  const used = new Set(s.listSessions().flatMap((x) => s.listDevices(x.id).map((d) => d.personId)));
  return s.listPersons().flatMap((p) => (used.has(p.id) ? [p.name] : []));
}
