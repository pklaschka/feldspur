/**
 * IPC calls for the project: open and create, undo and history, project overview, citing, clipboard. Backups:
 * `backups.ts`.
 *
 * Counterparts in the UI (`apps/desktop/src/renderer/`): start page and project switch (`shell/App.tsx`,
 * `project/Recent.tsx`), undo (`shell/history.ts`, `shell/History.tsx`), change log (`project/ChangeLog.tsx`), overview
 * (`project/Overview.tsx`), backups (`project/Backups.tsx`) and “Feldspur zitieren” (cite Feldspur,
 * `shell/Citation.tsx`).
 */
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { clipboard, ClipboardItem, dialog, shell } from "electron";
import type { TouchedRow } from "@feldspur/core";
import { createFieldCalendarSvg, getProjectDataset, setProjectDataset, type CalendarDay } from "@feldspur/media";
import type { DatasetInfo } from "@feldspur/core";
import { getNativeText, setNativeTexts } from "../native-texts.ts";
import { rememberUILocale } from "../ui-locale.ts";
import { handle } from "./handle.ts";
import {
  IPC,
  type AppMenu,
  type ChangeLogRequest,
  type HistoryResult,
  type HistoryTarget,
  type PlaceInProject,
  type SessionView,
  type TextEdit,
  TEXT_EDITS,
} from "../../shared/api.ts";
import { formatChangeLogCsv, getChangeLogSteps } from "../changelog.ts";
import { setAppMenu } from "../menu.ts";
import { getOverviewSessions } from "../export-settings.ts";
import { getSessionView } from "../view.ts";
import { handleUndoableChange } from "./undoable.ts";
import { forgetProject, getRecentProjects, rememberLastPlace } from "../recent.ts";
import { cancelCitationLookup, getCitationInfo, lookupCitationDoi } from "../citation.ts";
import { isCitationLink } from "../../shared/citation.ts";
import type { NativeTexts } from "../../shared/native-texts.ts";
import {
  getCurrentStore,
  openStore,
  getParentWindow,
  getProjectInfo,
  requireProjectInfo,
  requireStore,
  requireStillOpen,
  takePendingExternalOpenError,
} from "../state.ts";
import { defineErrors, type ErrorsOf, missing } from "@feldspur/core/errors";

const E = defineErrors("main/ipc/project", {
  projectNotFound: missing<{ path: string }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type ProjectIpcErrors = ErrorsOf<typeof E>;

/**
 * Run undo/redo and assemble the result for the UI.
 *
 * @param sessionId The session open in the UI; its view comes back unless the step deleted it.
 */
function stepThroughHistory(redo: boolean, sessionId: string | null): HistoryResult {
  const store = requireStore();
  const label = redo ? store.history.redo() : store.history.undo();
  const sessionStillExists = sessionId && store.listSessions().some((session) => session.id === sessionId);
  const sessionView = sessionStillExists ? getSessionView(store, sessionId) : null;
  return {
    label,
    project: requireProjectInfo(),
    sessionView,
    target: label && sessionView ? findHistoryTarget(store.history.getLastTouchedRows(), sessionView) : null,
  };
}

/** The first changed row that can be shown in the UI (transcript, note, diary, source). */
function findHistoryTarget(rows: TouchedRow[], sessionView: SessionView): HistoryTarget | null {
  const known = new Set(sessionView.sources.map((source) => source.id));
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
      const regionSourceId = regions[0]?.sourceId;
      const entryId = toStringOrNull(row.id);
      if (regionSourceId && entryId && known.has(regionSourceId))
        return { kind: "diary", entryId, sourceId: regionSourceId };
      // An entry without a scan (= „Eintrag ohne Scan“) belongs to the open session by its own session id.
      if (!regionSourceId && entryId && row.session_id === sessionView.session.id)
        return { kind: "diary", entryId, sourceId: null };
    }
  }
  // Otherwise the source concerned (time evidence, anchors, episode adjustments, the source itself).
  for (const { table, row } of rows) {
    const rowSourceId =
      table === "sources" ? toStringOrNull(row.id) : (toStringOrNull(row.source_id) ?? toStringOrNull(row.a_source_id));
    if (rowSourceId && known.has(rowSourceId)) return { kind: "source", sourceId: rowSourceId };
  }
  return null;
}

/** Registers the calls for the project, one group after the other. */
export function registerProjectIpc(): void {
  registerHistoryIpc();
  registerProjectFileIpc();
  registerOverviewIpc();
  registerAppIpc();
}

/** Undo, redo and the permanent change log. */
function registerHistoryIpc(): void {
  handle(IPC.undo, (_event, sessionId: string | null) => stepThroughHistory(false, sessionId));
  handle(IPC.redo, (_event, sessionId: string | null) => stepThroughHistory(true, sessionId));

  handle(IPC.getHistoryState, () => getCurrentStore()?.history.getState() ?? { undo: null, redo: null, serial: 0 });
  handle(IPC.changeLog, (_event, request: ChangeLogRequest) => {
    const store = getCurrentStore();
    return store ? getChangeLogSteps(store, request) : [];
  });
  handle(IPC.exportChangeLog, async () => {
    const store = requireStore();
    const info = requireProjectInfo();
    const dialogResult = await dialog.showSaveDialog(getParentWindow(), {
      title: getNativeText("saveChangeLog"),
      defaultPath: join(dirname(info.path), `${basename(info.path, ".feldspur")}_Aenderungsprotokoll.csv`),
      filters: [{ name: "CSV", extensions: ["csv"] }],
    });
    if (dialogResult.canceled || !dialogResult.filePath) return null;
    await writeFile(dialogResult.filePath, formatChangeLogCsv(requireStillOpen(store).history), "utf8");
    return dialogResult.filePath;
  });
}

/** Opening and creating a project file, and the list “Zuletzt geöffnet” (recent) with each project's last place. */
function registerProjectFileIpc(): void {
  handle(IPC.getCurrentProject, () => getProjectInfo());

  handle(IPC.newProject, async () => {
    const dialogResult = await dialog.showSaveDialog(getParentWindow(), {
      title: getNativeText("newProject"),
      defaultPath: "Feldforschung.feldspur",
      filters: [{ name: getNativeText("projectFiles"), extensions: ["feldspur"] }],
    });
    if (dialogResult.canceled || !dialogResult.filePath) return null;
    const path = dialogResult.filePath.endsWith(".feldspur")
      ? dialogResult.filePath
      : `${dialogResult.filePath}.feldspur`;
    return openStore(path, { create: !existsSync(path) });
  });

  handle(IPC.openProject, async () => {
    const dialogResult = await dialog.showOpenDialog(getParentWindow(), {
      title: getNativeText("openProject"),
      properties: ["openFile"],
      filters: [{ name: getNativeText("projectFiles"), extensions: ["feldspur"] }],
    });
    const path = dialogResult.filePaths[0];
    return dialogResult.canceled || !path ? null : openStore(path, { create: false });
  });

  handle(IPC.getRecentProjects, () => getRecentProjects());
  handle(IPC.openRecent, (_event, path: string) => {
    if (!existsSync(path)) throw E.projectNotFound({ path });
    return openStore(path, { create: false });
  });
  handle(IPC.forgetRecent, (_event, path: string) => forgetProject(path));
  handle(IPC.takePendingExternalOpenError, () => takePendingExternalOpenError());
  // Not a change to the project: the place lives in the recent list on this machine (`recent.ts`).
  handle(IPC.rememberPlace, (_event, projectPath: string, place: PlaceInProject) =>
    rememberLastPlace(requireStore(), projectPath, place),
  );
}

/** The project overview: its sessions, the dataset details and the field calendar. */
function registerOverviewIpc(): void {
  handle(IPC.getProjectOverview, () => {
    const store = requireStore();
    return {
      sessions: getOverviewSessions(store),
      citation: getCitationInfo(),
      dataset: getProjectDataset(store),
    };
  });
  // Apply to the whole project and are stored in the project file: an undo step (issue #206).
  handleUndoableChange(IPC.setProjectDataset, "Angaben zum Datensatz geändert", (_event, dataset: DatasetInfo) =>
    setProjectDataset(requireStore(), dataset),
  );
  handle(IPC.saveFieldCalendar, async (_event, days: CalendarDay[]) => {
    if (!Array.isArray(days) || !days.length) return null;
    const info = requireProjectInfo();
    const dialogResult = await dialog.showSaveDialog(getParentWindow(), {
      title: getNativeText("saveFieldCalendar"),
      defaultPath: join(dirname(info.path), `${basename(info.path, ".feldspur")}_Feldkalender.svg`),
      filters: [{ name: getNativeText("svgFiles"), extensions: ["svg"] }],
    });
    if (dialogResult.canceled || !dialogResult.filePath) return null;
    await writeFile(dialogResult.filePath, createFieldCalendarSvg(days), "utf8");
    return dialogResult.filePath;
  });
}

/**
 * Everything around the project that the app itself provides: “Feldspur zitieren” (cite Feldspur), the clipboard, the
 * application menu, the texts of native windows and undo in text fields.
 */
function registerAppIpc(): void {
  handle(IPC.getCitationInfo, () => getCitationInfo());
  handle(IPC.lookupCitationDoi, () => lookupCitationDoi());
  handle(IPC.cancelCitationLookup, () => cancelCitationLookup());
  handle(IPC.copyText, (_event, text: string) => clipboard.writeText(String(text)));
  handle(IPC.copyTable, (_event, html: string, text: string) =>
    clipboard.write([new ClipboardItem({ "text/html": String(html), "text/plain": String(text) })]),
  );
  handle(IPC.openCitationLink, async (_event, url: string) => {
    if (isCitationLink(String(url))) await shell.openExternal(String(url));
  });
  // Application menu: built by the UI from its commands (`renderer/shell/menu.ts`).
  handle(IPC.setMenu, (_event, menus: AppMenu[]) => setAppMenu(menus));
  // Texts of the operating system's own windows, in the UI's language (`shared/native-texts.ts`).
  handle(IPC.setNativeTexts, (_event, texts: NativeTexts) => setNativeTexts(texts));
  // The UI's language for the start of the next window (`../ui-locale.ts`); anything but a language code is ignored.
  handle(IPC.rememberUILocale, (_event, locale: string) => rememberUILocale(String(locale)));
  // Sent by the UI, so checked against the list like the menu's roles: anything else does nothing.
  handle(IPC.editText, (event, action: TextEdit) => {
    if (!Object.hasOwn(TEXT_EDITS, action)) return;
    if (action === "redo") event.sender.redo();
    else event.sender.undo();
  });
}
