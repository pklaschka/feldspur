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
import { lastProjectParent, projectDirIn, runProjectExport } from "../project-export.ts";
import { setProjectFormat } from "../montage-format.ts";
import { undoableView } from "./undoable.ts";
import { README_NAME, verifyFolder, type MontageFormat } from "@feldspur/media";
import { buildSessionView } from "../view.ts";
import { checkOriginals, relinkFile, searchOriginals } from "../originals.ts";
import { trackFileCheckRun, fileCheckRunNow } from "../file-check-run.ts";
import { citationInfo } from "../citation.ts";
import { softwareLine } from "../../shared/methods-table.ts";
import { ALL_VERSIONS_DOI } from "../../shared/citation.ts";
import { parentWindow, requireStore, stillOpen, whileOpen } from "../state.ts";

/**
 * Software line for the LIESMICH (readme) and its reference for the metadata: as in “Feldspur zitieren” (cite
 * Feldspur), without network.
 */
function softwareInfo(): { software: string; softwareRef: { version: string; url: string } } {
  const citation = citationInfo();
  const doi = citation.versionDoi?.doi ?? ALL_VERSIONS_DOI;
  return {
    software: softwareLine({ version: citation.version, released: citation.released, doi }),
    softwareRef: { version: citation.version, url: `https://doi.org/${doi}` },
  };
}

export function registerExportIpc(): void {
  registerOverlayBridge();

  handle(IPC.previewExport, (_e, sessionId: string, realtime?: boolean) =>
    previewExport(requireStore(), sessionId, realtime),
  );
  handle(IPC.exportStatus, (_e, sessionId: string, opts: ExportRequest) =>
    exportStatus(requireStore(), sessionId, opts),
  );
  handle(IPC.exportCard, (_e, sessionId: string, opts: ExportRequest) => exportCard(requireStore(), sessionId, opts));
  handle(IPC.openExportFile, async (_event, sessionId: string, name: string) => {
    // Only files that belong to this export: the name comes from the export record, never a free path.
    const exportRecord = requireStore().getExportRecord(sessionId);
    if (!exportRecord?.files.includes(String(name))) return false;
    const path = join(exportRecord.dir, String(name));
    if (!existsSync(path)) return false;
    return (await shell.openPath(path)) === "";
  });
  handle(IPC.watchPreview, (_e, sessionId: string, realtime?: boolean) =>
    watchPreview(requireStore(), sessionId, realtime),
  );
  // Resolution and frame rate apply to the whole project and are stored in the project file: an undo step.
  undoableView(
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
      const dialogResult = await dialog.showOpenDialog(parentWindow(), {
        title: "Wohin ausgeben?",
        buttonLabel: "Hier ausgeben",
        defaultPath: lastParent,
        properties: ["openDirectory", "createDirectory"],
      });
      if (dialogResult.canceled || !dialogResult.filePaths[0]) return null;
      parent = dialogResult.filePaths[0];
      stillOpen(store);
    }
    return runExport(store, event.sender, sessionId, parent, { ...options, ...softwareInfo() });
  });
  handle(IPC.cancelExport, (_e, sessionId: string) => cancelExport(sessionId));
  // “Alle Einsätze ausgeben…” (export all sessions) in the overview (issue #209).
  let projectDir: string | null = null;
  handle(IPC.exportProject, async (event, sessionIds: string[], options: ProjectExportRequest) => {
    const store = requireStore();
    let dir = typeof options.dir === "string" && options.dir ? options.dir : undefined;
    if (!dir) {
      const dialogResult = await dialog.showOpenDialog(parentWindow(), {
        title: "Wohin soll der Projektordner?",
        buttonLabel: "Hier ausgeben",
        defaultPath: lastProjectParent(store),
        properties: ["openDirectory", "createDirectory"],
      });
      if (dialogResult.canceled || !dialogResult.filePaths[0]) return null;
      dir = projectDirIn(stillOpen(store), dialogResult.filePaths[0]);
    }
    const ids = Array.isArray(sessionIds) ? sessionIds.map(String) : [];
    const result = await whileOpen(
      store,
      runProjectExport(store, event.sender, ids, dir, { ...options, ...softwareInfo() }),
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
    const dialogResult = await dialog.showOpenDialog(parentWindow(), {
      title: "Ausgabeordner prüfen",
      buttonLabel: "Diesen Ordner prüfen",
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
  handle(IPC.getFileCheckRun, () => fileCheckRunNow());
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
    const dialogResult = await dialog.showOpenDialog(parentWindow(), {
      title: "Ordner mit den Originalen wählen",
      buttonLabel: "Hier suchen",
      properties: ["openDirectory"],
    });
    const dir = dialogResult.filePaths[0];
    if (dialogResult.canceled || !dir) return null;
    stillOpen(store);
    // The run starts once the folder is chosen: while the dialog is open, nothing runs yet.
    const result = await trackFileCheckRun({ sessionId, task: "searching" }, (reportProgress) =>
      whileOpen(
        store,
        searchOriginals(store, sessionId, dir, (done, phase, fileName) =>
          reportProgress({ phase, done, total: 0, fileName }),
        ),
      ),
    );
    return { view: buildSessionView(store, sessionId), result };
  });
  handle(IPC.relinkOriginal, async (_event, sourceId: string) => {
    const store = requireStore();
    const source = store.getSource(sourceId);
    const dialogResult = await dialog.showOpenDialog(parentWindow(), {
      title: `Originaldatei für ${source.label} (${source.fileName}) wählen`,
      defaultPath: existsSync(dirname(source.originalPath)) ? dirname(source.originalPath) : undefined,
      properties: ["openFile"],
    });
    const path = dialogResult.filePaths[0];
    if (dialogResult.canceled || !path) return null;
    const sessionId = await whileOpen(store, relinkFile(stillOpen(store), sourceId, path));
    return buildSessionView(store, sessionId);
  });
  handle(IPC.showInFolder, (_e, path: string) => shell.showItemInFolder(path));
}
