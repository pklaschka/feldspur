/**
 * IPC calls for exporting: preview, state, export, checking and relocating originals.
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
import { IPC, type ExportRequest, type FeldspurApi, type ProjectExportRequest } from "../../shared/api.ts";
import { abortExport, cancelExport, runExport } from "../export.ts";
import { throttleProgress } from "../export-progress.ts";
import { getExportStatus } from "../export-settings.ts";
import { registerOverlayBridge } from "../export-renderer-bridge.ts";
import { getExportCard, getSessionTranscriptPreview } from "../export-preview.ts";
import { getSessionPreview } from "../session-preview.ts";
import { runProjectExport } from "../project-export.ts";
import { findFolderContainingLastProjectFolder, resolveProjectDir } from "../project-export-folder.ts";
import { setProjectFormat } from "../montage-format.ts";
import { handleSessionChange } from "./undoable.ts";
import { README_NAME, verifyFolder, type MontageFormat } from "@feldspur/media";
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
  registerSessionExportIpc();
  registerProjectExportIpc();
  registerFolderCheckIpc();
  registerOriginalsIpc();
}

/**
 * Exports a session into a folder: the one given, the one of the last export when asked to reuse it, or one chosen
 * with the system's dialog.
 *
 * @returns null if the dialog was cancelled.
 */
async function exportSessionIntoFolder(
  sender: WebContents,
  sessionId: string,
  options: ExportRequest,
): ReturnType<FeldspurApi["exportSession"]> {
  const store = requireStore();
  // The folder that contains the last export's subfolder of the session serves as the default.
  const lastExportDir = store.getExportRecord(sessionId)?.dir;
  const lastParentDir = lastExportDir && existsSync(dirname(lastExportDir)) ? dirname(lastExportDir) : undefined;
  let parentDir = options.dir || (options.reuseDir ? lastParentDir : undefined);
  if (!parentDir) {
    const dialogResult = await dialog.showOpenDialog(getParentWindow(), {
      title: getNativeText("chooseExportFolder"),
      buttonLabel: getNativeText("exportHere"),
      defaultPath: lastParentDir,
      properties: ["openDirectory", "createDirectory"],
    });
    if (dialogResult.canceled || !dialogResult.filePaths[0]) return null;
    parentDir = dialogResult.filePaths[0];
    requireStillOpen(store);
  }
  return runExport(store, sender, sessionId, parentDir, { ...options, ...getSoftwareInfo() });
}

/** One session: preview, state and card of its export, the export itself, its files and the montage format. */
function registerSessionExportIpc(): void {
  handle(IPC.getSessionTranscriptPreview, (_event, sessionId: string, montageMode?: MontageMode) =>
    getSessionTranscriptPreview(requireStore(), sessionId, montageMode),
  );
  handle(IPC.getExportStatus, (_event, sessionId: string, exportRequest: ExportRequest) =>
    getExportStatus(requireStore(), sessionId, exportRequest),
  );
  handle(IPC.getExportCard, (_event, sessionId: string, exportRequest: ExportRequest) =>
    getExportCard(requireStore(), sessionId, exportRequest),
  );
  handle(IPC.openExportFile, async (_event, sessionId: string, fileName: string) => {
    // Only files that belong to this export: the name comes from the export record, never a free path.
    const lastExport = requireStore().getExportRecord(sessionId);
    if (!lastExport?.files.includes(String(fileName))) return false;
    const path = join(lastExport.dir, String(fileName));
    if (!existsSync(path)) return false;
    return (await shell.openPath(path)) === "";
  });
  handle(IPC.getSessionPreview, (_event, sessionId: string, montageMode: MontageMode) =>
    getSessionPreview(requireStore(), sessionId, montageMode),
  );
  // Resolution and frame rate apply to the whole project and are stored in the project file: an undo step.
  handleSessionChange(
    IPC.setMontageFormat,
    "Videoeinstellungen geändert",
    (store, sessionId: string, format: MontageFormat) => {
      setProjectFormat(store, format);
      return sessionId;
    },
  );
  handle(IPC.exportSession, (event, sessionId: string, options: ExportRequest) =>
    exportSessionIntoFolder(event.sender, sessionId, options),
  );
  handle(IPC.cancelExport, (_event, sessionId: string) => cancelExport(sessionId));
}

/** “Alle Einsätze ausgeben…” (export all sessions) in the overview (issue #209), and the readme it writes. */
function registerProjectExportIpc(): void {
  // The folder this run of the app exported the project into last; only its readme may be opened.
  let lastProjectDir: string | null = null;
  handle(IPC.exportProject, async (event, sessionIds: string[], options: ProjectExportRequest) => {
    const store = requireStore();
    let projectDir = typeof options.dir === "string" && options.dir ? options.dir : undefined;
    if (!projectDir) {
      const dialogResult = await dialog.showOpenDialog(getParentWindow(), {
        title: getNativeText("chooseProjectFolder"),
        buttonLabel: getNativeText("exportHere"),
        defaultPath: findFolderContainingLastProjectFolder(store),
        properties: ["openDirectory", "createDirectory"],
      });
      if (dialogResult.canceled || !dialogResult.filePaths[0]) return null;
      projectDir = resolveProjectDir(requireStillOpen(store), dialogResult.filePaths[0]);
    }
    const checkedSessionIds = Array.isArray(sessionIds) ? sessionIds.map(String) : [];
    const projectExport = await runWhileOpen(
      store,
      runProjectExport(store, event.sender, checkedSessionIds, projectDir, { ...options, ...getSoftwareInfo() }),
    );
    lastProjectDir = projectExport.dir;
    return projectExport;
  });
  handle(IPC.cancelProjectExport, () => abortExport());
  handle(IPC.openProjectReadme, async () => {
    const path = lastProjectDir ? join(lastProjectDir, README_NAME) : null;
    if (!path || !existsSync(path)) return false;
    return (await shell.openPath(path)) === "";
  });
}

/** “Ordner prüfen…” (check folder, issue #208): needs no open project, read-only. */
function registerFolderCheckIpc(): void {
  let folderCheck: AbortController | null = null;
  handle(IPC.checkFolder, async (event, suggestedDir?: string) => {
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
      return await verifyFolder(chosenDir, {
        signal: controller.signal,
        onProgress: throttleProgress((done, total) => {
          if (!event.sender.isDestroyed()) event.sender.send(IPC.folderCheckProgress, { done, total });
        }),
      });
    } catch (error) {
      if (controller.signal.aborted) return null;
      throw error;
    } finally {
      if (folderCheck === controller) folderCheck = null;
    }
  });
  handle(IPC.cancelFolderCheck, () => folderCheck?.abort());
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
