/**
 * IPC calls for exporting: preview, state, export, checking and relocating originals.
 *
 * Counterparts in the UI (`apps/desktop/src/renderer/`): “Ausgeben” (export) step (`ExportStep.tsx`, `exportState.tsx`,
 * `export/`), the montage preview (“Vorschau” step, `Watch.tsx`) and the originals check (`Originals.tsx`). The export
 * is not an undo step: it does not change research data, only the record of the last export. Newly linked originals, on
 * the other hand, enter themselves into the history (`../originals.ts`). The export's work is in `../export.ts`.
 */
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { dialog, shell } from "electron";
import { getNativeText } from "../native-texts.ts";
import { handle } from "./handle.ts";
import { IPC, type ExportRequest, type ProjectExportRequest } from "../../shared/api.ts";
import {
  abortExport,
  cancelExport,
  exportCard,
  exportStatus,
  watchPreview,
  previewExport,
  registerOverlayBridge,
  runExport,
} from "../export.ts";
import { findFolderContainingLastProjectFolder, resolveProjectDir, runProjectExport } from "../project-export.ts";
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
    software: formatSoftwareLine({ version: citation.version, released: citation.released, doi }),
    softwareRef: { version: citation.version, url: `https://doi.org/${doi}` },
  };
}

export function registerExportIpc(): void {
  registerOverlayBridge();

  handle(IPC.previewExport, (_event, sessionId: string, realtime?: boolean) =>
    previewExport(requireStore(), sessionId, realtime),
  );
  handle(IPC.exportStatus, (_event, sessionId: string, opts: ExportRequest) =>
    exportStatus(requireStore(), sessionId, opts),
  );
  handle(IPC.exportCard, (_event, sessionId: string, opts: ExportRequest) =>
    exportCard(requireStore(), sessionId, opts),
  );
  handle(IPC.openExportFile, async (_event, sessionId: string, name: string) => {
    // Only files that belong to this export: the name comes from the export record, never a free path.
    const lastExport = requireStore().getExportRecord(sessionId);
    if (!lastExport?.files.includes(String(name))) return false;
    const path = join(lastExport.dir, String(name));
    if (!existsSync(path)) return false;
    return (await shell.openPath(path)) === "";
  });
  handle(IPC.watchPreview, (_event, sessionId: string, realtime?: boolean) =>
    watchPreview(requireStore(), sessionId, realtime),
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
  handle(IPC.exportSession, async (event, sessionId: string, options: ExportRequest) => {
    const store = requireStore();
    let parent = options.dir;
    // The folder of the last export (which contains the session's subfolder) serves as the default.
    const lastDir = store.getExportRecord(sessionId)?.dir;
    const lastParent = lastDir && existsSync(dirname(lastDir)) ? dirname(lastDir) : undefined;
    if (!parent && options.reuseDir) parent = lastParent;
    if (!parent) {
      const dialogResult = await dialog.showOpenDialog(getParentWindow(), {
        title: getNativeText("chooseExportFolder"),
        buttonLabel: getNativeText("exportHere"),
        defaultPath: lastParent,
        properties: ["openDirectory", "createDirectory"],
      });
      if (dialogResult.canceled || !dialogResult.filePaths[0]) return null;
      parent = dialogResult.filePaths[0];
      requireStillOpen(store);
    }
    return runExport(store, event.sender, sessionId, parent, { ...options, ...getSoftwareInfo() });
  });
  handle(IPC.cancelExport, (_event, sessionId: string) => cancelExport(sessionId));
  // “Alle Einsätze ausgeben…” (export all sessions) in the overview (issue #209).
  let projectDir: string | null = null;
  handle(IPC.exportProject, async (event, sessionIds: string[], options: ProjectExportRequest) => {
    const store = requireStore();
    let dir = typeof options.dir === "string" && options.dir ? options.dir : undefined;
    if (!dir) {
      const dialogResult = await dialog.showOpenDialog(getParentWindow(), {
        title: getNativeText("chooseProjectFolder"),
        buttonLabel: getNativeText("exportHere"),
        defaultPath: findFolderContainingLastProjectFolder(store),
        properties: ["openDirectory", "createDirectory"],
      });
      if (dialogResult.canceled || !dialogResult.filePaths[0]) return null;
      dir = resolveProjectDir(requireStillOpen(store), dialogResult.filePaths[0]);
    }
    const ids = Array.isArray(sessionIds) ? sessionIds.map(String) : [];
    const result = await runWhileOpen(
      store,
      runProjectExport(store, event.sender, ids, dir, { ...options, ...getSoftwareInfo() }),
    );
    projectDir = result.dir;
    return result;
  });
  handle(IPC.cancelProjectExport, () => abortExport());
  handle(IPC.openProjectReadme, async () => {
    // Only the LIESMICH (readme) of the folder this session wrote last: never a free path.
    const path = projectDir ? join(projectDir, README_NAME) : null;
    if (!path || !existsSync(path)) return false;
    return (await shell.openPath(path)) === "";
  });
  // “Ordner prüfen…” (check folder, issue #208): needs no open project, read-only.
  let folderCheck: AbortController | null = null;
  handle(IPC.checkFolder, async (event, dir?: string) => {
    const dialogResult = await dialog.showOpenDialog(getParentWindow(), {
      title: getNativeText("checkExportFolder"),
      buttonLabel: getNativeText("checkThisFolder"),
      defaultPath: typeof dir === "string" && existsSync(dir) ? dir : undefined,
      properties: ["openDirectory"],
    });
    const chosen = dialogResult.filePaths[0];
    if (dialogResult.canceled || !chosen) return null;
    folderCheck?.abort();
    const controller = new AbortController();
    folderCheck = controller;
    let last = 0;
    try {
      return await verifyFolder(chosen, {
        signal: controller.signal,
        onProgress: (done, total) => {
          const now = Date.now();
          if (done !== 0 && done !== total && now - last < 100) return;
          last = now;
          if (!event.sender.isDestroyed()) event.sender.send(IPC.folderCheckProgress, { done, total });
        },
      });
    } catch (error) {
      if (controller.signal.aborted) return null;
      throw error;
    } finally {
      if (folderCheck === controller) folderCheck = null;
    }
  });
  handle(IPC.cancelFolderCheck, () => folderCheck?.abort());
  // Originals: check, search in a folder, relink one by one.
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
    const dir = dialogResult.filePaths[0];
    if (dialogResult.canceled || !dir) return null;
    requireStillOpen(store);
    // The run starts once the folder is chosen: while the dialog is open, nothing runs yet.
    const result = await trackFileCheckRun({ sessionId, task: "searching" }, (reportProgress) =>
      runWhileOpen(
        store,
        searchOriginals(store, sessionId, dir, (done, phase, fileName) =>
          reportProgress({ phase, done, total: 0, fileName }),
        ),
      ),
    );
    return { sessionView: getSessionView(store, sessionId), result };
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
