/**
 * IPC calls for exporting: defaults, preview, state, export, the running export and how the last ones ended, checking an
 * output folder, checking and relocating originals.
 *
 * Counterparts in the UI (`apps/desktop/src/renderer/`): the rooms “Ausgabe” (`rooms/output/`) and “Vorschau”
 * (`rooms/preview/`) and the originals check (`project/Originals.tsx`). The export
 * is not an undo step: it does not change research data, only the record of the last export. Newly linked originals, on
 * the other hand, enter themselves into the history (`../originals.ts`). The export's work is in `../export.ts`.
 */
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import type { ExportDefaults, MontageMode, ProjectStore } from "@feldspur/core";
import { dialog, shell, type WebContents } from "electron";
import { getNativeText } from "../native-texts.ts";
import { handle } from "./handle.ts";
import {
  IPC,
  type ExportFileKind,
  type ProjectExportRequest,
  type SessionExportRequest,
  type SessionOutputOutcome,
} from "../../shared/api.ts";
import { getExportDefaults, setExportDefaults } from "../export-defaults.ts";
import { runSessionExport } from "../export.ts";
import {
  abortExport,
  forgetSessionOutputOutcome,
  getCurrentOutputRun,
  getProjectOutputOutcome,
  getSessionOutputOutcome,
  keepProjectOutputOutcome,
  requireNoOutputRun,
} from "../export-run.ts";
import { getExportStatus, getMontageFormat } from "../export-settings.ts";
import { registerOverlayBridge } from "../export-renderer-bridge.ts";
import { getSessionPreview } from "../session-preview.ts";
import { getSessionOutputOverview } from "../session-output-overview.ts";
import { findProjectReadmePath, runProjectExport } from "../project-export.ts";
import { getProjectOutputOverview } from "../project-output-overview.ts";
import {
  cancelOutputFolderCheck,
  checkOutputFolder,
  getCurrentOutputFolderCheckRun,
  requireNoOutputFolderCheck,
} from "../output-folder-check-run.ts";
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
  registerExportDefaultsIpc();
  registerSessionExportIpc();
  registerOutputRunIpc();
  registerProjectExportIpc();
  registerOutputFolderCheckIpc();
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
async function askForExportDir(
  titleKey: "chooseExportFolder" | "chooseOutputFolder",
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
 * Asks for the project's output folder and keeps it as the default, as an undo step.
 *
 * @returns The defaults after the change; null if the dialog was cancelled.
 */
async function askForOutputDir(
  store: ProjectStore,
  buttonKey: "exportHere" | "useThisFolder",
): Promise<ExportDefaults | null> {
  const outputDir = await askForExportDir("chooseOutputFolder", buttonKey, getExportDefaults(store).outputDir);
  if (!outputDir) return null;
  return requireStillOpen(store).history.record(DEFAULTS_STEP_LABEL, () => setExportDefaults(store, { outputDir }));
}

/** The project's output folder; asks for it if none is chosen yet. null: the dialog was cancelled. */
const getOrAskForOutputDir = async (store: ProjectStore): Promise<string | null> =>
  getExportDefaults(store).outputDir ?? (await askForOutputDir(store, "exportHere"))?.outputDir ?? null;

/** The folder a session's export goes into, as the request names it; null: a folder dialog was cancelled. */
async function getRequestedParentDir(store: ProjectStore, request: SessionExportRequest): Promise<string | null> {
  if (request.parentDir) return request.parentDir;
  if (request.askForOtherDir)
    return askForExportDir("chooseExportFolder", "exportHere", getExportDefaults(store).outputDir);
  return getOrAskForOutputDir(store);
}

/** Exports a session with the project's defaults and what the request says differently this time. */
async function exportSessionAsRequested(
  sender: WebContents,
  sessionId: string,
  request: SessionExportRequest,
): Promise<SessionOutputOutcome | null> {
  const store = requireStore();
  // Before a dialog asks for a folder nothing could be exported into right now.
  requireNoOutputRun();
  const parentDir = await getRequestedParentDir(store, request);
  if (!parentDir) return null;
  requireStillOpen(store);
  return runSessionExport({
    store,
    webContents: sender,
    sessionId,
    parentDir,
    options: {
      settings: { ...getExportDefaults(store), ...request.overrides },
      acceptOriginals: request.acceptOriginals,
      rewriteAll: request.rewriteAll,
      ...getSoftwareInfo(),
    },
  });
}

/** The project's defaults for the export. */
function registerExportDefaultsIpc(): void {
  handle(IPC.getExportDefaults, () => getExportDefaults(requireStore()));
  // They belong to the project and are stored in the project file: an undo step.
  handleUndoableChange(IPC.setExportDefaults, DEFAULTS_STEP_LABEL, (_event, patch) =>
    setExportDefaults(requireStore(), patch),
  );
  handle(IPC.chooseOutputDir, () => askForOutputDir(requireStore(), "useThisFolder"));
  handle(IPC.getMontageVideoBytesPerHour, () =>
    estimateMontageBytesPerHour(getMontageFormat(getExportDefaults(requireStore())), getSizeFactor()),
  );
}

/** One session: what the rooms show of it, the export itself and its files. */
function registerSessionExportIpc(): void {
  handle(IPC.getSessionPreview, (_event, sessionId: string, montageMode: MontageMode) =>
    getSessionPreview(requireStore(), sessionId, montageMode),
  );
  handle(IPC.getSessionOutputOverview, (_event, sessionId: string) =>
    getSessionOutputOverview(requireStore(), sessionId),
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
  handle(IPC.showSessionOutputDir, async (_event, sessionId: string) => {
    const dir = requireStore().getExportRecord(sessionId)?.dir;
    if (!dir || !existsSync(dir)) return false;
    return (await shell.openPath(dir)) === "";
  });
  handle(IPC.exportSession, (event, sessionId: string, request: SessionExportRequest) =>
    exportSessionAsRequested(event.sender, sessionId, request),
  );
}

/** The running export and how the last ones ended, also for a window that was reloaded. */
function registerOutputRunIpc(): void {
  handle(IPC.getOutputRun, () => getCurrentOutputRun());
  handle(IPC.cancelOutputRun, () => abortExport());
  handle(IPC.getSessionOutputOutcome, (_event, sessionId: string) => getSessionOutputOutcome(sessionId));
  handle(IPC.dismissSessionOutputOutcome, (_event, sessionId: string) => forgetSessionOutputOutcome(sessionId));
  handle(IPC.getProjectOutputOutcome, () => getProjectOutputOutcome());
  handle(IPC.dismissProjectOutputOutcome, () => keepProjectOutputOutcome(null));
}

/** “Alle Einsätze ausgeben” (export all sessions) in the overview (issue #209), and the readme it writes. */
function registerProjectExportIpc(): void {
  // The folder this run of the app exported the project into last; only it and its readme may be opened.
  let lastProjectDir: string | null = null;
  handle(IPC.getProjectOutputOverview, () => getProjectOutputOverview(requireStore()));
  handle(IPC.exportProject, async (event, request: ProjectExportRequest) => {
    const store = requireStore();
    requireNoOutputRun();
    const outputDir = await getOrAskForOutputDir(store);
    if (!outputDir) return null;
    requireStillOpen(store);
    const projectExportResult = await runWhileOpen(
      store,
      runProjectExport(store, event.sender, outputDir, {
        settings: getExportDefaults(store),
        sessionIds: request.sessionIds,
        acceptOriginalsSessionIds: request.acceptOriginalsSessionIds,
        ...getSoftwareInfo(),
      }),
    );
    lastProjectDir = projectExportResult.dir;
    return projectExportResult;
  });
  handle(IPC.openProjectReadme, async () => {
    const path = lastProjectDir && findProjectReadmePath(lastProjectDir);
    if (!path) return false;
    return (await shell.openPath(path)) === "";
  });
  handle(IPC.showProjectOutputDir, async () => {
    if (!lastProjectDir || !existsSync(lastProjectDir)) return false;
    return (await shell.openPath(lastProjectDir)) === "";
  });
}

/** “Prüfsummen prüfen…” (check folder, issue #208): needs no open project, read-only. */
function registerOutputFolderCheckIpc(): void {
  handle(IPC.getOutputFolderCheckRun, () => getCurrentOutputFolderCheckRun());
  handle(IPC.checkOutputFolder, async (_event, suggestedDir?: string) => {
    requireNoOutputFolderCheck();
    const dialogResult = await dialog.showOpenDialog(getParentWindow(), {
      title: getNativeText("checkExportFolder"),
      buttonLabel: getNativeText("checkThisFolder"),
      defaultPath: typeof suggestedDir === "string" && existsSync(suggestedDir) ? suggestedDir : undefined,
      properties: ["openDirectory"],
    });
    const chosenDir = dialogResult.filePaths[0];
    if (dialogResult.canceled || !chosenDir) return null;
    return checkOutputFolder(chosenDir);
  });
  handle(IPC.cancelOutputFolderCheck, () => cancelOutputFolderCheck());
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
