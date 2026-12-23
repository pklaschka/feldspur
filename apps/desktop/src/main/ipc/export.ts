/**
 * IPC calls for exporting: defaults, preview, state, export, the running export and how the last ones ended, checking an
 * export folder, checking and relocating originals.
 *
 * Counterparts in the UI (`apps/desktop/src/renderer/`): the rooms “Ausgabe” (`rooms/export/`) and “Vorschau”
 * (`rooms/preview/`) and the originals check (`project/Originals.tsx`). The export
 * is not an undo step: it does not change research data, only the record of the last export. Newly linked originals, on
 * the other hand, enter themselves into the history (`../originals.ts`). The export's work is in `../export.ts`.
 */
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import type { ProjectExportDefaults, MontageMode, ProjectStore } from "@feldspur/core";
import { dialog, shell, type WebContents } from "electron";
import { getNativeText } from "../native-texts.ts";
import { handle } from "./handle.ts";
import {
  IPC,
  type ExportFileKind,
  type ProjectExportRequest,
  type SessionExportRequest,
  type SessionExportOutcome,
} from "../../shared/api.ts";
import { getProjectExportDefaults, setProjectExportDefaults } from "../project-export-defaults.ts";
import { runSessionExport } from "../export.ts";
import {
  abortExport,
  forgetSessionExportOutcome,
  getCurrentExportRun,
  getProjectExportOutcome,
  getSessionExportOutcome,
  keepProjectExportOutcome,
  requireNoExportRun,
} from "../export-run.ts";
import { getExportStatus, getMontageFormat } from "../export-settings.ts";
import { registerOverlayBridge } from "../export-renderer-bridge.ts";
import { getSessionPreview } from "../session-preview.ts";
import { getSessionExportOverview } from "../session-export-overview.ts";
import { findProjectReadmePath, runProjectExport } from "../project-export.ts";
import { getProjectExportOverview } from "../project-export-overview.ts";
import {
  cancelExportFolderCheck,
  checkExportFolder,
  getCurrentExportFolderCheckRun,
  requireNoExportFolderCheck,
} from "../export-folder-check-run.ts";
import { getSizeFactor } from "../montage-size.ts";
import { handleUndoableChange } from "./undoable.ts";
import { estimateMontageBytesPerHour, getExportFileKind } from "@feldspur/media";
import { getSessionView } from "../view.ts";
import { checkOriginals, relinkFile, searchOriginals } from "../originals.ts";
import { trackFileCheckRun, getCurrentFileCheckRun } from "../file-check-run.ts";
import { getCitationInfo } from "../citation.ts";
import { formatSoftwareLine } from "../../shared/methods-table.ts";
import { ALL_VERSIONS_DOI } from "../../shared/citation.ts";
import { getParentWindow, requireStore, requireStillOpen, runWhileOpen } from "../state.ts";

/**
 * Software line for the LIESMICH (readme) and its reference for the metadata: as in “Feldspur zitieren” (cite
 * Feldspur), without network.
 */
function getSoftwareInfo(): { software: string; softwareRef: { version: string; url: string } } {
  const citation = getCitationInfo();
  const doi = citation.versionDoi?.doi ?? ALL_VERSIONS_DOI;
  return {
    software: formatSoftwareLine({
      version: citation.version,
      releasePlainDateString: citation.releasePlainDateString,
      doi,
    }),
    softwareRef: { version: citation.version, url: `https://doi.org/${doi}` },
  };
}

/** Registers the calls for exporting, one group after the other. */
export function registerExportIpc(): void {
  registerOverlayBridge();
  registerProjectExportDefaultsIpc();
  registerSessionExportIpc();
  registerExportRunIpc();
  registerProjectExportIpc();
  registerExportFolderCheckIpc();
  registerOriginalsIpc();
}

/** Label of the undo step for every change of the defaults. */
const DEFAULTS_STEP_LABEL = "Vorgaben für die Ausgabe geändert";

/**
 * The system's folder dialog for the folder to export into.
 *
 * @param defaultPath Where the dialog starts, if that folder is there.
 * @returns null if it was cancelled.
 */
async function askForFolderToExportInto(
  titleKey: "chooseTargetExportFolder" | "chooseProjectExportFolder",
  buttonKey: "exportHere" | "useThisFolder",
  defaultPath: string | null,
): Promise<string | null> {
  const dialogResult = await dialog.showOpenDialog(getParentWindow(), {
    title: getNativeText(titleKey),
    buttonLabel: getNativeText(buttonKey),
    defaultPath: defaultPath && existsSync(defaultPath) ? defaultPath : undefined,
    properties: ["openDirectory", "createDirectory"],
  });
  return dialogResult.canceled ? null : (dialogResult.filePaths[0] ?? null);
}

/**
 * Asks for the project's export folder and keeps it as the default, as an undo step.
 *
 * @returns The defaults after the change; null if the dialog was cancelled.
 */
async function askForExportDir(
  store: ProjectStore,
  buttonKey: "exportHere" | "useThisFolder",
): Promise<ProjectExportDefaults | null> {
  const exportDir = await askForFolderToExportInto(
    "chooseProjectExportFolder",
    buttonKey,
    getProjectExportDefaults(store).exportDir,
  );
  if (!exportDir) return null;
  return requireStillOpen(store).history.record(DEFAULTS_STEP_LABEL, () =>
    setProjectExportDefaults(store, { exportDir }),
  );
}

/** The project's export folder; asks for it if none is chosen yet. null: the dialog was cancelled. */
const getOrAskForExportDir = async (store: ProjectStore): Promise<string | null> =>
  getProjectExportDefaults(store).exportDir ?? (await askForExportDir(store, "exportHere"))?.exportDir ?? null;

/** The folder a session's export goes into, as the request names it; null: a folder dialog was cancelled. */
async function getRequestedTargetExportDir(store: ProjectStore, request: SessionExportRequest): Promise<string | null> {
  if (request.targetExportDir) return request.targetExportDir;
  if (request.askForOtherDir)
    return askForFolderToExportInto(
      "chooseTargetExportFolder",
      "exportHere",
      getProjectExportDefaults(store).exportDir,
    );
  return getOrAskForExportDir(store);
}

/** Exports a session with the project's defaults and what the request says differently this time. */
async function exportSessionAsRequested(
  sender: WebContents,
  sessionId: string,
  request: SessionExportRequest,
): Promise<SessionExportOutcome | null> {
  const store = requireStore();
  // Before a dialog asks for a folder nothing could be exported into right now.
  requireNoExportRun();
  const targetExportDir = await getRequestedTargetExportDir(store, request);
  if (!targetExportDir) return null;
  requireStillOpen(store);
  return runSessionExport({
    store,
    webContents: sender,
    sessionId,
    targetExportDir,
    options: {
      settings: { ...getProjectExportDefaults(store), ...request.overrides },
      overrides: request.overrides,
      acceptOriginals: request.acceptOriginals,
      rewriteAll: request.rewriteAll,
      ...getSoftwareInfo(),
    },
  });
}

/** The project's defaults for the export. */
function registerProjectExportDefaultsIpc(): void {
  handle(IPC.getProjectExportDefaults, () => getProjectExportDefaults(requireStore()));
  // They belong to the project and are stored in the project file: an undo step.
  handleUndoableChange(IPC.setProjectExportDefaults, DEFAULTS_STEP_LABEL, (_event, patch) =>
    setProjectExportDefaults(requireStore(), patch),
  );
  handle(IPC.chooseExportDir, () => askForExportDir(requireStore(), "useThisFolder"));
  handle(IPC.getMontageVideoBytesPerHour, () =>
    estimateMontageBytesPerHour(getMontageFormat(getProjectExportDefaults(requireStore())), getSizeFactor()),
  );
}

/** One session: what the rooms show of it, the export itself and its files. */
function registerSessionExportIpc(): void {
  handle(IPC.getSessionPreview, (_event, sessionId: string, montageMode: MontageMode) =>
    getSessionPreview(requireStore(), sessionId, montageMode),
  );
  handle(IPC.getSessionExportOverview, (_event, sessionId: string) =>
    getSessionExportOverview(requireStore(), sessionId),
  );
  handle(IPC.getExportStatus, (_event, sessionId: string) => getExportStatus(requireStore(), sessionId));
  handle(IPC.openExportFile, async (_event, sessionId: string, exportFileKind: ExportFileKind) => {
    // Only files that belong to this export: the name comes from the export record, never a free path.
    const lastExport = requireStore().getExportRecord(sessionId);
    const fileName = lastExport?.files.find((name) => getExportFileKind(name) === exportFileKind);
    if (!lastExport || !fileName) return false;
    const path = join(lastExport.dir, fileName);
    if (!existsSync(path)) return false;
    return (await shell.openPath(path)) === "";
  });
  handle(IPC.showSessionExportDir, async (_event, sessionId: string) => {
    const dir = requireStore().getExportRecord(sessionId)?.dir;
    if (!dir || !existsSync(dir)) return false;
    return (await shell.openPath(dir)) === "";
  });
  handle(IPC.exportSession, (event, sessionId: string, request: SessionExportRequest) =>
    exportSessionAsRequested(event.sender, sessionId, request),
  );
}

/** The running export and how the last ones ended, also for a window that was reloaded. */
function registerExportRunIpc(): void {
  handle(IPC.getExportRun, () => getCurrentExportRun());
  handle(IPC.cancelExportRun, () => abortExport());
  handle(IPC.getSessionExportOutcome, (_event, sessionId: string) => getSessionExportOutcome(sessionId));
  handle(IPC.dismissSessionExportOutcome, (_event, sessionId: string) => forgetSessionExportOutcome(sessionId));
  handle(IPC.getProjectExportOutcome, () => getProjectExportOutcome());
  handle(IPC.dismissProjectExportOutcome, () => keepProjectExportOutcome(null));
}

/** “Alle Einsätze ausgeben” (export all sessions) in the overview (issue #209), and the readme it writes. */
function registerProjectExportIpc(): void {
  // The folder this run of the app exported the project into last; only it and its readme may be opened.
  let lastProjectDir: string | null = null;
  handle(IPC.getProjectExportOverview, () => getProjectExportOverview(requireStore()));
  handle(IPC.exportProject, async (event, request: ProjectExportRequest) => {
    const store = requireStore();
    requireNoExportRun();
    const exportDir = await getOrAskForExportDir(store);
    if (!exportDir) return null;
    requireStillOpen(store);
    const projectExportOutcome = await runWhileOpen(
      store,
      runProjectExport(store, event.sender, exportDir, {
        settings: getProjectExportDefaults(store),
        sessionIds: request.sessionIds,
        acceptOriginalsSessionIds: request.acceptOriginalsSessionIds,
        ...getSoftwareInfo(),
      }),
    );
    lastProjectDir = projectExportOutcome.dir;
    return projectExportOutcome;
  });
  handle(IPC.openProjectReadme, async () => {
    const path = lastProjectDir && findProjectReadmePath(lastProjectDir);
    if (!path) return false;
    return (await shell.openPath(path)) === "";
  });
  handle(IPC.showProjectExportDir, async () => {
    if (!lastProjectDir || !existsSync(lastProjectDir)) return false;
    return (await shell.openPath(lastProjectDir)) === "";
  });
}

/** “Prüfsummen prüfen…” (check folder, issue #208): needs no open project, read-only. */
function registerExportFolderCheckIpc(): void {
  handle(IPC.getExportFolderCheckRun, () => getCurrentExportFolderCheckRun());
  handle(IPC.checkExportFolder, async (_event, suggestedDir?: string) => {
    requireNoExportFolderCheck();
    const dialogResult = await dialog.showOpenDialog(getParentWindow(), {
      title: getNativeText("checkExportFolder"),
      buttonLabel: getNativeText("checkThisFolder"),
      defaultPath: typeof suggestedDir === "string" && existsSync(suggestedDir) ? suggestedDir : undefined,
      properties: ["openDirectory"],
    });
    const chosenDir = dialogResult.filePaths[0];
    if (dialogResult.canceled || !chosenDir) return null;
    return checkExportFolder(chosenDir);
  });
  handle(IPC.cancelExportFolderCheck, () => cancelExportFolderCheck());
}

/** Originals: check, search in a folder, relink one by one, show one in its folder. */
function registerOriginalsIpc(): void {
  handle(IPC.getFileCheckRun, () => getCurrentFileCheckRun());
  handle(IPC.checkOriginals, (_event, sessionId: string, video: boolean) =>
    trackFileCheckRun({ sessionId, task: "checking" }, (reportProgress) =>
      checkOriginals(requireStore(), sessionId, {
        video,
        onProgress: (done, total, fileName) => reportProgress({ phase: "checking", done, total, fileName }),
      }),
    ),
  );
  handle(IPC.searchOriginals, async (_event, sessionId: string) => {
    const store = requireStore();
    const dialogResult = await dialog.showOpenDialog(getParentWindow(), {
      title: getNativeText("chooseOriginalsFolder"),
      buttonLabel: getNativeText("searchHere"),
      properties: ["openDirectory"],
    });
    const searchDir = dialogResult.filePaths[0];
    if (dialogResult.canceled || !searchDir) return null;
    requireStillOpen(store);
    // The run starts once the folder is chosen: while the dialog is open, nothing runs yet.
    const originalsSearch = await trackFileCheckRun({ sessionId, task: "searching" }, (reportProgress) =>
      runWhileOpen(
        store,
        searchOriginals(store, sessionId, searchDir, (done, phase, fileName) =>
          reportProgress({ phase, done, total: 0, fileName }),
        ),
      ),
    );
    return { sessionView: getSessionView(store, sessionId), result: originalsSearch };
  });
  handle(IPC.relinkOriginal, async (_event, sourceId: string) => {
    const store = requireStore();
    const source = store.getSource(sourceId);
    const dialogResult = await dialog.showOpenDialog(getParentWindow(), {
      title: getNativeText("chooseOriginalFile", { label: source.label, fileName: source.fileName }),
      defaultPath: existsSync(dirname(source.originalPath)) ? dirname(source.originalPath) : undefined,
      properties: ["openFile"],
    });
    const path = dialogResult.filePaths[0];
    if (dialogResult.canceled || !path) return null;
    const sessionId = await runWhileOpen(store, relinkFile(requireStillOpen(store), sourceId, path));
    return getSessionView(store, sessionId);
  });
  handle(IPC.showInFolder, (_event, path: string) => shell.showItemInFolder(path));
}
