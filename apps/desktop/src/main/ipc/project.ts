/**
 * IPC calls for the project: open and create, undo and history, project overview, citing, clipboard. Backups:
 * `backups.ts`.
 *
 * Counterparts in the UI (`apps/desktop/src/renderer/`): start page and project switch (`shell/App.tsx`,
 * `project/start/Recent.tsx`), undo (`shell/history.ts`, `shell/History.tsx`), change log (`project/changeLog/ChangeLog.tsx`), overview
 * (`project/overview/Overview.tsx`), backups (`project/backups/Backups.tsx`) and “Feldspur zitieren” (cite Feldspur,
 * `shell/help/Citation.tsx`).
 */
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { clipboard, ClipboardItem, dialog, shell } from "electron";
import { createFieldCalendarSvg, getProjectDataset, setProjectDataset, type CalendarDay } from "@feldspur/media";
import type { DatasetInfo } from "@feldspur/core";
import {
  getMainWindow,
  getNativeText,
  getParentWindow,
  rememberUILocale,
  setAppMenu,
  setNativeTexts,
  setWindowBackgroundColor,
} from "../window/index.ts";
import { handle } from "./handle.ts";
import {
  IPC,
  type AppMenu,
  type ChangeLogRequest,
  type HistoryResult,
  type PlaceInProject,
  type RecentProject,
  type TextEdit,
  TEXT_EDITS,
} from "../../shared/api/index.ts";
import {
  cancelCitationLookup,
  findHistoryTarget,
  forgetProject,
  formatChangeLogCsv,
  getChangeLogSteps,
  getCitationInfo,
  getRecentProjects,
  lookupCitationDoi,
  rememberLastPlace,
} from "../project/index.ts";
import { getOverviewSessions } from "../export/index.ts";
import {
  allowShowingInFolder,
  showAllowedPathInFolder,
  showProjectInFolder,
  showSourceInFolder,
} from "../file-manager/index.ts";
import { getSessionView } from "../view/index.ts";
import { handleUndoableChange } from "./undoable.ts";
import { isCitationLink } from "../../shared/citation.ts";
import type { NativeTexts } from "../../shared/native-texts.ts";
import { defineErrors, type ErrorsOf, defineMissingError } from "@feldspur/core/errors";
import { openStore, switchProject, takePendingExternalOpenError } from "../project-lifecycle/index.ts";
import {
  getCurrentStore,
  getProjectInfo,
  requireProjectInfo,
  requireStillOpen,
  requireStore,
} from "../open-project.ts";

const E = defineErrors("main/ipc/project", {
  projectNotFound: defineMissingError<{ path: string }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type ProjectIpcErrors = ErrorsOf<typeof E>;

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
    historyTarget: label && sessionView ? findHistoryTarget(store.history.getLastTouchedRows(), sessionView) : null,
  };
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
    return switchProject(() => openStore(path, { create: !existsSync(path) }));
  });

  handle(IPC.openProject, async () => {
    const dialogResult = await dialog.showOpenDialog(getParentWindow(), {
      title: getNativeText("openProject"),
      properties: ["openFile"],
      filters: [{ name: getNativeText("projectFiles"), extensions: ["feldspur"] }],
    });
    const path = dialogResult.filePaths[0];
    return dialogResult.canceled || !path ? null : switchProject(() => openStore(path, { create: false }));
  });

  handle(IPC.getRecentProjects, () => allowShowingRecentProjects(getRecentProjects()));
  handle(IPC.openRecent, (_event, path: string) => {
    if (!existsSync(path)) throw E.projectNotFound({ path });
    return switchProject(() => openStore(path, { create: false }));
  });
  handle(IPC.forgetRecent, (_event, path: string) => allowShowingRecentProjects(forgetProject(path)));
  handle(IPC.takePendingExternalOpenError, () => takePendingExternalOpenError());
  // Not a change to the project: the place lives in the recent list on this machine (`recent.ts`).
  handle(IPC.rememberPlace, (_event, projectPath: string, place: PlaceInProject) =>
    allowShowingRecentProjects(rememberLastPlace(requireStore(), projectPath, place)),
  );
}

/** The list of recent projects as the UI is told it: each of them can be shown in the file manager. */
function allowShowingRecentProjects(recentProjects: RecentProject[]): RecentProject[] {
  for (const recentProject of recentProjects) allowShowingInFolder(recentProject.path);
  return recentProjects;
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
    // The button that shows the file in its folder, next to “Gespeichert als …”, asks for exactly this path.
    allowShowingInFolder(dialogResult.filePath);
    return dialogResult.filePath;
  });
}

/**
 * Everything around the project that the app itself provides: “Feldspur zitieren” (cite Feldspur), the clipboard,
 * showing a file in the file manager, the application menu, the texts of native windows and undo in text fields.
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
  handle(IPC.showInFolder, (_event, path: string) => showAllowedPathInFolder(String(path)));
  handle(IPC.showProjectInFolder, () => showProjectInFolder());
  handle(IPC.showSourceInFolder, (_event, sourceId: string) => showSourceInFolder(String(sourceId)));
  // Application menu: built by the UI from its commands (`renderer/shell/nativeMenu/menu.ts`).
  handle(IPC.setMenu, (_event, menus: AppMenu[]) => setAppMenu(menus));
  // Texts of the operating system's own windows, in the UI's language (`shared/native-texts.ts`).
  handle(IPC.setNativeTexts, (_event, texts: NativeTexts) => setNativeTexts(texts));
  // The UI's language for the start of the next window (`../window/ui-locale.ts`); anything but a language code is ignored.
  handle(IPC.rememberUILocale, (_event, locale: string) => rememberUILocale(String(locale)));
  // The ground of the page, for the window behind it (`../window/window-background-color.ts`); anything but a hex color is
  // ignored.
  handle(IPC.setWindowBackgroundColor, (_event, hexColor: string) =>
    setWindowBackgroundColor(getMainWindow(), String(hexColor)),
  );
  // Sent by the UI, so checked against the list like the menu's roles: anything else does nothing.
  handle(IPC.editText, (event, action: TextEdit) => {
    if (!Object.hasOwn(TEXT_EDITS, action)) return;
    if (action === "redo") event.sender.redo();
    else event.sender.undo();
  });
}
