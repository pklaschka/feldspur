/**
 * IPC calls for exporting: defaults, preview, state, export, the running export and how the last ones ended, checking
 * an export folder.
 *
 * Counterparts in the UI (`apps/desktop/src/renderer/`): the rooms “Ausgabe” (`rooms/export/`) and “Vorschau”
 * (`rooms/preview/`), “Alle Einsätze ausgeben” and the defaults (`project/ProjectExport….tsx`). The export is not an
 * undo step: it does not change research data, only the record of the last export; a change of the defaults is one. The
 * export's work is in `../export.ts`.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { ProjectExportDefaults, MontageMode, ProjectStore } from "@feldspur/core";
import { dialog, shell, type WebContents } from "electron";
import { getNativeText } from "../native-texts.ts";
import { handle } from "./handle.ts";
import {
  IPC,
  type ExportFileKind,
  type ImageRefJPEGFailure,
  type OneTimeExportDirAnswer,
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
import { getExportStatus } from "../export-settings.ts";
import { showPathInFileManager } from "../export-path-to-fix.ts";
import {
  forgetOneTimeExportDir,
  getOneTimeExportDir,
  isProjectExportDir,
  keepOneTimeExportDir,
  takeUpOneTimeExportDir,
} from "../one-time-export-dir.ts";
import { registerOverlayBridge } from "../export-renderer-bridge.ts";
import { getSessionPreview, logImageRefJPEGFailure } from "../session-preview.ts";
import { getSessionExportOverview } from "../session-export-overview.ts";
import { findProjectReadmePath, runProjectExport } from "../project-export.ts";
import { getProjectExportOverview } from "../project-export-overview.ts";
import {
  cancelExportFolderCheck,
  checkExportFolder,
  getCurrentExportFolderCheckRun,
  requireNoExportFolderCheck,
} from "../export-folder-check-run.ts";
import { getLearnedPictureSizeFactor } from "../montage-size.ts";
import { handleUndoableChange } from "./undoable.ts";
import { estimateMontageBytesPerHour, getExportFileKind, getMontageFormat, isSamePath } from "@feldspur/media";
import { getCitationInfo } from "../citation.ts";
import { formatSoftwareLine } from "../../shared/methods-table.ts";
import { ALL_VERSIONS_DOI } from "../../shared/citation.ts";
import { getParentWindow, requireStore, requireStillOpen, runWhileOpen } from "../state.ts";
import { createBugError } from "@feldspur/core/errors";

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

/**
 * Whether the main process itself knows `dir` as a folder the session's next export may go into: the project's export
 * folder, the one chosen for this one time, or the one its last export stopped in.
 */
function isKnownTargetExportDir(store: ProjectStore, sessionId: string, dir: string): boolean {
  const oneTimeExportDir = getOneTimeExportDir(store, sessionId);
  const sessionExportOutcome = getSessionExportOutcome(sessionId);
  const stoppedInDir =
    sessionExportOutcome && sessionExportOutcome.kind !== "written" ? sessionExportOutcome.targetExportDir : null;
  return (
    isProjectExportDir(store, dir) ||
    (oneTimeExportDir !== null && isSamePath(oneTimeExportDir, dir)) ||
    (stoppedInDir !== null && isSamePath(stoppedInDir, dir))
  );
}

/**
 * The folder a session's export goes into, as the request names it. The request only says which of the folders the
 * person chose in a dialog is meant: an export writes and deletes there, so the UI never names a path of its own.
 *
 * @returns null: the folder dialog was cancelled.
 * @throws A bug error for a folder the main process does not know for this session.
 */
async function getRequestedTargetExportDir(
  store: ProjectStore,
  sessionId: string,
  request: SessionExportRequest,
): Promise<string | null> {
  if (!request.targetExportDir) return getOrAskForExportDir(store);
  if (!isKnownTargetExportDir(store, sessionId, request.targetExportDir))
    throw createBugError("main/ipc/export", "The UI asked for an export into a folder that was not chosen for it");
  return request.targetExportDir;
}

/** “Einmalig in anderen Ordner ausgeben…”: asks for the folder of the session's next export; starts nothing. */
async function askForOneTimeExportDir(sessionId: string): Promise<OneTimeExportDirAnswer> {
  const store = requireStore();
  requireNoExportRun();
  const chosenDir = await askForFolderToExportInto(
    "chooseOneTimeExportFolder",
    "useThisFolder",
    getOneTimeExportDir(store, sessionId) ?? getProjectExportDefaults(store).exportDir,
  );
  if (!chosenDir) return "cancelled";
  requireStillOpen(store);
  if (isProjectExportDir(store, chosenDir)) {
    forgetOneTimeExportDir(sessionId);
    return "isExportDir";
  }
  // Chosen anew after an export there stopped: the room shows what the next one does, not how that one ended.
  const sessionExportOutcome = getSessionExportOutcome(sessionId);
  if (
    sessionExportOutcome &&
    sessionExportOutcome.kind !== "written" &&
    isSamePath(sessionExportOutcome.targetExportDir, chosenDir)
  )
    forgetSessionExportOutcome(sessionId);
  keepOneTimeExportDir(sessionId, chosenDir);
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
  const targetExportDir = await getRequestedTargetExportDir(store, sessionId, request);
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
  handle(IPC.getMontageVideoBytesPerHour, () => {
    const montageFormat = getMontageFormat(getProjectExportDefaults(requireStore()));
    return estimateMontageBytesPerHour(montageFormat, getLearnedPictureSizeFactor(montageFormat.quality));
  });
}

/** The export of a session into the folder `dir`, as the project remembers it. */
const findExportRecordOfDir = (sessionId: string, dir: string) =>
  requireStore()
    .listExportRecords(sessionId)
    .find((exportRecord) => exportRecord.dir === dir);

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
  handle(IPC.openExportFile, async (_event, sessionId: string, dir: string, exportFileKind: ExportFileKind) => {
    // Only files that belong to an export: folder and name come from the export records, never a free path.
    const exportRecord = findExportRecordOfDir(sessionId, dir);
    const fileName = exportRecord?.files.find((name) => getExportFileKind(name) === exportFileKind);
    if (!exportRecord || !fileName) return false;
    const path = join(exportRecord.dir, fileName);
    if (!existsSync(path)) return false;
    return (await shell.openPath(path)) === "";
  });
  handle(IPC.showSessionExportDir, async (_event, sessionId: string, dir: string) => {
    const exportRecord = findExportRecordOfDir(sessionId, dir);
    if (!exportRecord || !existsSync(exportRecord.dir)) return false;
    return (await shell.openPath(exportRecord.dir)) === "";
  });
  handle(IPC.chooseOneTimeExportDir, (_event, sessionId: string) => askForOneTimeExportDir(sessionId));
  handle(IPC.forgetOneTimeExportDir, (_event, sessionId: string) => forgetOneTimeExportDir(sessionId));
  handle(IPC.showPathToFix, (_event, sessionId: string | null) => showPathToFix(sessionId));
  handle(IPC.exportSession, (event, sessionId: string, request: SessionExportRequest) =>
    exportSessionAsRequested(event.sender, sessionId, request),
  );
}

/** The running export and how the last ones ended, also for a window that was reloaded. */
function registerExportRunIpc(): void {
  handle(IPC.getExportRun, () => getCurrentExportRun());
  handle(IPC.cancelExportRun, () => abortExport());
  handle(IPC.getSessionExportOutcome, (_event, sessionId: string) => getSessionExportOutcome(sessionId));
  handle(IPC.dismissSessionExportOutcome, (_event, sessionId: string) => {
    forgetSessionExportOutcome(sessionId);
    takeUpOneTimeExportDir(sessionId);
  });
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

/** “Prüfsummen einer Ausgabe prüfen…” (check folder, issue #208): needs no open project, read-only. */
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
