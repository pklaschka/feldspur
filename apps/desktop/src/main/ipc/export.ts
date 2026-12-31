/**
 * IPC calls for exporting: defaults, preview, state, export, the running export and how the last ones ended, checking
 * an export folder.
 *
 * Counterparts in the UI (`apps/desktop/src/renderer/`): the rooms “Ausgabe” (`rooms/export/`) and “Vorschau”
 * (`rooms/preview/`), “Alle Einsätze ausgeben” and the defaults (`project/ProjectExport….tsx`). The export is not an
 * undo step: it does not change research data, only the record of the last export; a change of the defaults is one. The
 * export's work is in `../export/runs/session-export.ts`.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { ProjectExportDefaults, MontageMode, ProjectStore } from "@feldspur/core";
import { dialog, shell, type WebContents } from "electron";
import { getNativeText } from "../window/native-texts.ts";
import { handle } from "./handle.ts";
import {
  IPC,
  type ExportFileKind,
  type ImageRefJPEGFailure,
  type OneTimeExportFolderAnswer,
  type ProjectExportRequest,
  type SessionExportRequest,
  type SessionExportOutcome,
} from "../../shared/api.ts";
import { getProjectExportDefaults, setProjectExportDefaults } from "../export/runs/project-export-defaults.ts";
import { runSessionExport } from "../export/runs/session-export.ts";
import {
  abortExport,
  forgetSessionExportOutcome,
  getCurrentExportRun,
  getProjectExportOutcome,
  getSessionExportOutcome,
  setProjectExportOutcome,
  requireNoExportRun,
} from "../export/export-run.ts";
import { getExportStatus } from "../export/export-settings.ts";
import { showPathInFileManager } from "../export/export-path-to-fix.ts";
import {
  forgetOneTimeExportFolder,
  getOneTimeExportFolder,
  isProjectExportFolder,
  setOneTimeExportFolder,
  takeUpOneTimeExportFolder,
} from "../export/one-time-export-folder.ts";
import { registerOverlayBridge } from "../export/export-renderer-bridge.ts";
import { getSessionPreview, logImageRefJPEGFailure } from "../session/session-preview.ts";
import { getSessionExportOverview } from "../export/runs/session-export-overview.ts";
import { findProjectReadmePath, runProjectExport } from "../export/runs/project-export.ts";
import { getProjectExportOverview } from "../export/runs/project-export-overview.ts";
import {
  cancelExportFolderCheck,
  checkExportFolder,
  getCurrentExportFolderCheckRun,
  requireNoExportFolderCheck,
} from "../export/export-folder-check-run.ts";
import { getLearnedPictureSizeFactor } from "../export/montage-size.ts";
import { handleUndoableChange } from "./undoable.ts";
import { estimateMontageBytesPerHour, getExportFileKind, getMontageFormat, isSamePath } from "@feldspur/media";
import { getCitationInfo } from "../project/citation.ts";
import { formatSoftwareLine } from "../../shared/methods-table.ts";
import { ALL_VERSIONS_DOI } from "../../shared/citation.ts";
import { getParentWindow, requireStore, requireStillOpen, runWhileOpen } from "../state.ts";
import { createBugError } from "@feldspur/core/errors";

/** Label of the undo step for every change of the defaults. */
const DEFAULTS_STEP_LABEL = "Vorgaben für die Ausgabe geändert";

/** Registers the calls for exporting, one group after the other. */
export function registerExportIpc(): void {
  registerOverlayBridge();
  registerProjectExportDefaultsIpc();
  registerSessionExportIpc();
  registerExportRunIpc();
  registerProjectExportIpc();
  registerExportFolderCheckIpc();
}

/** The project's defaults for the export. */
function registerProjectExportDefaultsIpc(): void {
  handle(IPC.getProjectExportDefaults, () => getProjectExportDefaults(requireStore()));
  // They belong to the project and are stored in the project file: an undo step.
  handleUndoableChange(IPC.setProjectExportDefaults, DEFAULTS_STEP_LABEL, (_event, patch) =>
    setProjectExportDefaults(requireStore(), patch),
  );
  handle(IPC.chooseExportFolder, () => chooseExportFolder());
  handle(IPC.getMontageVideoBytesPerHour, () => {
    const montageFormat = getMontageFormat(getProjectExportDefaults(requireStore()));
    return estimateMontageBytesPerHour(montageFormat, getLearnedPictureSizeFactor(montageFormat.quality));
  });
}

/** Has the person choose the project's export folder anew. null: the dialog was cancelled. */
async function chooseExportFolder(): Promise<ProjectExportDefaults | null> {
  const store = requireStore();
  const chosenFolder = await getOrChooseExportFolder(store, { choosesAnew: true });
  return chosenFolder === null ? null : getProjectExportDefaults(requireStillOpen(store));
}

/**
 * The project's export folder. Shows the dialog if none is chosen yet; what is chosen there is kept as the default, as
 * an undo step.
 *
 * @param options.choosesAnew Show the dialog even if a folder is chosen already: the person wants another one, and
 *   nothing is exported afterwards. Default: false, an export follows.
 * @returns null if the dialog was cancelled.
 */
async function getOrChooseExportFolder(
  store: ProjectStore,
  options: { choosesAnew?: boolean } = {},
): Promise<string | null> {
  const { choosesAnew = false } = options;
  const currentExportFolder = getProjectExportDefaults(store).exportFolder;
  if (currentExportFolder && !choosesAnew) return currentExportFolder;
  const chosenFolder = await showExportFolderDialog(
    "chooseProjectExportFolder",
    choosesAnew ? "useThisFolder" : "exportHere",
    currentExportFolder,
  );
  if (!chosenFolder) return null;
  requireStillOpen(store).history.record(DEFAULTS_STEP_LABEL, () =>
    setProjectExportDefaults(store, { exportFolder: chosenFolder }),
  );
  return chosenFolder;
}

/**
 * The system's folder dialog for the folder to export into.
 *
 * @param defaultPath Where the dialog starts, if that folder is there.
 * @returns null if it was cancelled.
 */
async function showExportFolderDialog(
  titleKey: "chooseOneTimeExportFolder" | "chooseProjectExportFolder",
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

/** One session: what the rooms show of it, the export itself and its files. */
function registerSessionExportIpc(): void {
  handle(IPC.getSessionPreview, (_event, sessionId: string, montageMode: MontageMode) =>
    getSessionPreview(requireStore(), sessionId, montageMode),
  );
  handle(IPC.logImageRefJPEGFailure, (_event, imageRefJPEGFailure: ImageRefJPEGFailure) =>
    logImageRefJPEGFailure(requireStore(), imageRefJPEGFailure),
  );
  handle(IPC.getSessionExportOverview, (_event, sessionId: string) =>
    getSessionExportOverview(requireStore(), sessionId),
  );
  handle(IPC.getExportStatus, (_event, sessionId: string) => getExportStatus(requireStore(), sessionId));
  handle(IPC.openExportFile, async (_event, sessionId: string, folder: string, exportFileKind: ExportFileKind) => {
    // Only files that belong to an export: folder and name come from the export records, never a free path.
    const exportRecord = findExportRecordOfFolder(sessionId, folder);
    const fileName = exportRecord?.files.find((name) => getExportFileKind(name) === exportFileKind);
    if (!exportRecord || !fileName) return false;
    const path = join(exportRecord.folder, fileName);
    if (!existsSync(path)) return false;
    return (await shell.openPath(path)) === "";
  });
  handle(IPC.showSessionExportFolder, async (_event, sessionId: string, folder: string) => {
    const exportRecord = findExportRecordOfFolder(sessionId, folder);
    if (!exportRecord || !existsSync(exportRecord.folder)) return false;
    return (await shell.openPath(exportRecord.folder)) === "";
  });
  handle(IPC.chooseOneTimeExportFolder, (_event, sessionId: string) => chooseOneTimeExportFolder(sessionId));
  handle(IPC.forgetOneTimeExportFolder, (_event, sessionId: string) => forgetOneTimeExportFolder(sessionId));
  handle(IPC.showPathToFix, (_event, sessionId: string | null) => showPathToFix(sessionId));
  handle(IPC.exportSession, (event, sessionId: string, request: SessionExportRequest) =>
    exportSessionAsRequested(event.sender, sessionId, request),
  );
}

/** “Einmalig in anderen Ordner ausgeben…”: asks for the folder of the session's next export; starts nothing. */
async function chooseOneTimeExportFolder(sessionId: string): Promise<OneTimeExportFolderAnswer> {
  const store = requireStore();
  requireNoExportRun();
  const chosenFolder = await showExportFolderDialog(
    "chooseOneTimeExportFolder",
    "useThisFolder",
    getOneTimeExportFolder(store, sessionId) ?? getProjectExportDefaults(store).exportFolder,
  );
  if (!chosenFolder) return "cancelled";
  requireStillOpen(store);
  if (isProjectExportFolder(store, chosenFolder)) {
    forgetOneTimeExportFolder(sessionId);
    return "isExportFolder";
  }
  // Chosen anew after an export there stopped: the room shows what the next one does, not how that one ended.
  const sessionExportOutcome = getSessionExportOutcome(sessionId);
  if (
    sessionExportOutcome &&
    sessionExportOutcome.outcomeKind !== "written" &&
    isSamePath(sessionExportOutcome.targetExportFolder, chosenFolder)
  )
    forgetSessionExportOutcome(sessionId);
  setOneTimeExportFolder(sessionId, chosenFolder);
  return "chosen";
}

/** Shows what the person has to clear after an export stopped; the path is looked up in its outcome kept here. */
async function showPathToFix(sessionId: string | null): Promise<boolean> {
  const exportOutcome = sessionId === null ? getProjectExportOutcome() : getSessionExportOutcome(sessionId);
  const pathToFix = exportOutcome && "pathToFix" in exportOutcome ? exportOutcome.pathToFix : null;
  return pathToFix !== null && showPathInFileManager(pathToFix);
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
  const targetExportFolder = await getRequestedTargetExportFolder(store, sessionId, request);
  if (!targetExportFolder) return null;
  requireStillOpen(store);
  return runSessionExport({
    store,
    webContents: sender,
    sessionId,
    targetExportFolder,
    sessionExportOptions: {
      exportSettings: { ...getProjectExportDefaults(store), ...request.overrides },
      overrides: request.overrides,
      acceptOriginals: request.acceptOriginals,
      rewriteAll: request.rewriteAll,
      ...getSoftwareInfo(),
    },
  });
}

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

/**
 * The folder a session's export goes into, as the request names it. The request only says which of the folders the
 * person chose in a dialog is meant: an export writes and deletes there, so the UI never names a path of its own.
 *
 * @returns null: the folder dialog was cancelled.
 * @throws A bug error for a folder the main process does not know for this session.
 */
async function getRequestedTargetExportFolder(
  store: ProjectStore,
  sessionId: string,
  request: SessionExportRequest,
): Promise<string | null> {
  if (!request.targetExportFolder) return getOrChooseExportFolder(store);
  if (!isKnownTargetExportFolder(store, sessionId, request.targetExportFolder))
    throw createBugError("main/ipc/export", "The UI asked for an export into a folder that was not chosen for it");
  return request.targetExportFolder;
}

/**
 * Whether the main process itself knows `folder` as a folder the session's next export may go into: the project's
 * export folder, the one chosen for this one time, or the one its last export stopped in.
 */
function isKnownTargetExportFolder(store: ProjectStore, sessionId: string, folder: string): boolean {
  const oneTimeExportFolder = getOneTimeExportFolder(store, sessionId);
  const sessionExportOutcome = getSessionExportOutcome(sessionId);
  const stoppedInFolder =
    sessionExportOutcome && sessionExportOutcome.outcomeKind !== "written"
      ? sessionExportOutcome.targetExportFolder
      : null;
  return (
    isProjectExportFolder(store, folder) ||
    (oneTimeExportFolder !== null && isSamePath(oneTimeExportFolder, folder)) ||
    (stoppedInFolder !== null && isSamePath(stoppedInFolder, folder))
  );
}

/** The export of a session into `folder`, as the project remembers it. */
function findExportRecordOfFolder(sessionId: string, folder: string) {
  return requireStore()
    .listExportRecords(sessionId)
    .find((exportRecord) => exportRecord.folder === folder);
}

/** The running export and how the last ones ended, also for a window that was reloaded. */
function registerExportRunIpc(): void {
  handle(IPC.getExportRun, () => getCurrentExportRun());
  handle(IPC.cancelExportRun, () => abortExport());
  handle(IPC.getSessionExportOutcome, (_event, sessionId: string) => getSessionExportOutcome(sessionId));
  handle(IPC.dismissSessionExportOutcome, (_event, sessionId: string) => {
    forgetSessionExportOutcome(sessionId);
    takeUpOneTimeExportFolder(sessionId);
  });
  handle(IPC.getProjectExportOutcome, () => getProjectExportOutcome());
  handle(IPC.dismissProjectExportOutcome, () => setProjectExportOutcome(null));
}

/** “Alle Einsätze ausgeben” (export all sessions) in the overview (issue #209), and the readme it writes. */
function registerProjectExportIpc(): void {
  // The folder this run of the app exported the project into last; only it and its readme may be opened.
  let lastProjectFolder: string | null = null;
  handle(IPC.getProjectExportOverview, () => getProjectExportOverview(requireStore()));
  handle(IPC.exportProject, async (event, request: ProjectExportRequest) => {
    const store = requireStore();
    requireNoExportRun();
    const exportFolder = await getOrChooseExportFolder(store);
    if (!exportFolder) return null;
    requireStillOpen(store);
    const projectExportOutcome = await runWhileOpen(
      store,
      runProjectExport(store, event.sender, exportFolder, {
        exportSettings: getProjectExportDefaults(store),
        sessionIds: request.sessionIds,
        acceptOriginalsSessionIds: request.acceptOriginalsSessionIds,
        ...getSoftwareInfo(),
      }),
    );
    lastProjectFolder = projectExportOutcome.folder;
    return projectExportOutcome;
  });
  handle(IPC.openProjectReadme, async () => {
    const path = lastProjectFolder && findProjectReadmePath(lastProjectFolder);
    if (!path) return false;
    return (await shell.openPath(path)) === "";
  });
  handle(IPC.showProjectExportFolder, async () => {
    if (!lastProjectFolder || !existsSync(lastProjectFolder)) return false;
    return (await shell.openPath(lastProjectFolder)) === "";
  });
}

/** “Prüfsummen einer Ausgabe prüfen…” (check folder, issue #208): needs no open project, read-only. */
function registerExportFolderCheckIpc(): void {
  handle(IPC.getExportFolderCheckRun, () => getCurrentExportFolderCheckRun());
  handle(IPC.checkExportFolder, async (_event, suggestedFolder?: string) => {
    requireNoExportFolderCheck();
    const dialogResult = await dialog.showOpenDialog(getParentWindow(), {
      title: getNativeText("checkExportFolder"),
      buttonLabel: getNativeText("checkThisFolder"),
      defaultPath: typeof suggestedFolder === "string" && existsSync(suggestedFolder) ? suggestedFolder : undefined,
      properties: ["openDirectory"],
    });
    const chosenFolder = dialogResult.filePaths[0];
    if (dialogResult.canceled || !chosenFolder) return null;
    return checkExportFolder(chosenFolder);
  });
  handle(IPC.cancelExportFolderCheck, () => cancelExportFolderCheck());
}
