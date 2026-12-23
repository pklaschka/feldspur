/**
 * IPC calls for exporting: defaults, preview, state, export, checking an output folder, checking and relocating
 * originals.
 *
 * Counterparts in the UI (`apps/desktop/src/renderer/`): the rooms “Ausgabe” (`rooms/output/`) and “Vorschau”
 * (`rooms/preview/`) and the originals check (`project/Originals.tsx`). The export
 * is not an undo step: it does not change research data, only the record of the last export. Newly linked originals, on
 * the other hand, enter themselves into the history (`../originals.ts`). The export's work is in `../export.ts`.
 */
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import type { MontageMode } from "@feldspur/core";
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
import { abortExport, runExport } from "../export.ts";
import { getExportStatus, getMontageFormat } from "../export-settings.ts";
import { registerOverlayBridge } from "../export-renderer-bridge.ts";
import { getSessionPreview } from "../session-preview.ts";
import { runProjectExport } from "../project-export.ts";
import { findFolderContainingLastProjectFolder, resolveProjectDir } from "../project-export-folder.ts";
import { getSizeFactor } from "../montage-size.ts";
import { handleUndoableChange } from "./undoable.ts";
import { estimateMontageBytesPerHour, getExportFileKind, README_NAME, verifyFolder } from "@feldspur/media";
import { createBugError } from "@feldspur/core/errors";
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

/** What a call answers whose work is not built yet; nothing in the UI calls it so far. */
const createNotBuiltError = (call: string) => createBugError("main/ipc/export", `${call} is not built yet`);

/** The system's folder dialog for the folder to export into; null if it was cancelled. */
async function askForExportDir(titleKey: "chooseExportFolder" | "chooseProjectFolder", defaultPath?: string) {
  const dialogResult = await dialog.showOpenDialog(getParentWindow(), {
    title: getNativeText(titleKey),
    buttonLabel: getNativeText("exportHere"),
    defaultPath,
    properties: ["openDirectory", "createDirectory"],
  });
  return dialogResult.canceled ? null : (dialogResult.filePaths[0] ?? null);
}

/** Exports a session into the folder the request names, or one chosen with the system's dialog. */
async function exportSessionIntoFolder(
  sender: WebContents,
  sessionId: string,
  request: SessionExportRequest,
): Promise<SessionOutputOutcome | null> {
  const store = requireStore();
  // The folder that contains the last export's subfolder of the session serves as the default of the dialog.
  const lastExportDir = store.getExportRecord(sessionId)?.dir;
  const lastParentDir = lastExportDir && existsSync(dirname(lastExportDir)) ? dirname(lastExportDir) : undefined;
  const parentDir = request.parentDir ?? (await askForExportDir("chooseExportFolder", lastParentDir));
  if (!parentDir) return null;
  requireStillOpen(store);
  const startedEpochMs = Date.now();
  const runResult = await runExport(store, sender, sessionId, parentDir, {
    ...getExportDefaults(store),
    ...request.overrides,
    acceptOriginals: request.acceptOriginals,
    rewriteAll: request.rewriteAll,
    ...getSoftwareInfo(),
  });
  if ("cancelled" in runResult) return { kind: "cancelled", exportFiles: runResult.exportFiles };
  if ("originals" in runResult) return { kind: "held", originalsCheck: runResult.originals, parentDir };
  const tookDurationMs = Date.now() - startedEpochMs;
  return { kind: "written", dir: runResult.dir, tookDurationMs, originalsCheckCounts: null };
}

/** The project's defaults for the export. */
function registerExportDefaultsIpc(): void {
  handle(IPC.getExportDefaults, () => getExportDefaults(requireStore()));
  // They belong to the project and are stored in the project file: an undo step.
  handleUndoableChange(IPC.setExportDefaults, "Vorgaben für die Ausgabe geändert", (_event, patch) =>
    setExportDefaults(requireStore(), patch),
  );
  handle(IPC.chooseOutputDir, () => {
    throw createNotBuiltError("chooseOutputDir");
  });
  handle(IPC.getMontageVideoBytesPerHour, () =>
    estimateMontageBytesPerHour(getMontageFormat(getExportDefaults(requireStore())), getSizeFactor()),
  );
}

/** One session: what the rooms show of it, the export itself and its files. */
function registerSessionExportIpc(): void {
  handle(IPC.getSessionPreview, (_event, sessionId: string, montageMode: MontageMode) =>
    getSessionPreview(requireStore(), sessionId, montageMode),
  );
  handle(IPC.getSessionOutputOverview, () => {
    throw createNotBuiltError("getSessionOutputOverview");
  });
  handle(IPC.getExportStatus, (_event, sessionId: string) => {
    const store = requireStore();
    return getExportStatus(store, sessionId, getExportDefaults(store));
  });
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
    exportSessionIntoFolder(event.sender, sessionId, request),
  );
}

/** The running export and how the last ones ended. Nothing is announced or kept so far. */
function registerOutputRunIpc(): void {
  handle(IPC.getOutputRun, () => null);
  handle(IPC.cancelOutputRun, () => abortExport());
  handle(IPC.getSessionOutputOutcome, () => null);
  handle(IPC.dismissSessionOutputOutcome, () => {});
  handle(IPC.getProjectOutputOutcome, () => null);
  handle(IPC.dismissProjectOutputOutcome, () => {});
}

/** “Alle Einsätze ausgeben” (export all sessions) in the overview (issue #209), and the readme it writes. */
function registerProjectExportIpc(): void {
  // The folder this run of the app exported the project into last; only its readme may be opened.
  let lastProjectDir: string | null = null;
  handle(IPC.getProjectOutputOverview, () => {
    throw createNotBuiltError("getProjectOutputOverview");
  });
  handle(IPC.exportProject, async (event, request: ProjectExportRequest) => {
    const store = requireStore();
    const chosenDir = await askForExportDir("chooseProjectFolder", findFolderContainingLastProjectFolder(store));
    if (!chosenDir) return null;
    const projectDir = resolveProjectDir(requireStillOpen(store), chosenDir);
    const projectExport = await runWhileOpen(
      store,
      runProjectExport(store, event.sender, request.sessionIds, projectDir, {
        ...getExportDefaults(store),
        accept: request.acceptOriginalsSessionIds,
        ...getSoftwareInfo(),
      }),
    );
    lastProjectDir = projectExport.dir;
    return projectExport;
  });
  handle(IPC.openProjectReadme, async () => {
    const path = lastProjectDir ? join(lastProjectDir, README_NAME) : null;
    if (!path || !existsSync(path)) return false;
    return (await shell.openPath(path)) === "";
  });
}

/** “Prüfsummen prüfen…” (check folder, issue #208): needs no open project, read-only. Announces no progress so far. */
function registerOutputFolderCheckIpc(): void {
  let folderCheck: AbortController | null = null;
  handle(IPC.getOutputFolderCheckRun, () => null);
  handle(IPC.checkOutputFolder, async (_event, suggestedDir?: string) => {
    const dialogResult = await dialog.showOpenDialog(getParentWindow(), {
      title: getNativeText("checkExportFolder"),
      buttonLabel: getNativeText("checkThisFolder"),
      defaultPath: typeof suggestedDir === "string" && existsSync(suggestedDir) ? suggestedDir : undefined,
      properties: ["openDirectory"],
    });
    const chosenDir = dialogResult.filePaths[0];
    if (dialogResult.canceled || !chosenDir) return null;
    folderCheck?.abort();
    const controller = new AbortController();
    folderCheck = controller;
    try {
      return await verifyFolder(chosenDir, { signal: controller.signal });
    } catch (error) {
      if (controller.signal.aborted) return null;
      throw error;
    } finally {
      if (folderCheck === controller) folderCheck = null;
    }
  });
  handle(IPC.cancelOutputFolderCheck, () => folderCheck?.abort());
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
