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
  const c = citationInfo();
  const doi = c.versionDoi?.doi ?? ALL_VERSIONS_DOI;
  return {
    software: softwareLine({ version: c.version, released: c.released, doi }),
    softwareRef: { version: c.version, url: `https://doi.org/${doi}` },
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
  handle(IPC.openExportFile, async (_e, sessionId: string, name: string) => {
    // Only files that belong to this export: the name comes from the export record, never a free path.
    const record = requireStore().getExportRecord(sessionId);
    if (!record?.files.includes(String(name))) return false;
    const path = join(record.dir, String(name));
    if (!existsSync(path)) return false;
    return (await shell.openPath(path)) === "";
  });
  handle(IPC.watchPreview, (_e, sessionId: string, realtime?: boolean) =>
    watchPreview(requireStore(), sessionId, realtime),
  );
  // Resolution and frame rate apply to the whole project and are stored in the project file: an undo step.
  undoableView(IPC.setMontageFormat, "Videoeinstellungen geändert", (s, sessionId: string, format: MontageFormat) => {
    setProjectFormat(s, format);
    return sessionId;
  });
  handle(IPC.exportSession, async (e, sessionId: string, opts: ExportRequest) => {
    const s = requireStore();
    let parent = opts.dir;
    // The folder of the last export (which contains the session's subfolder) serves as the default.
    const lastDir = s.getExportRecord(sessionId)?.dir;
    const lastParent = lastDir && existsSync(dirname(lastDir)) ? dirname(lastDir) : undefined;
    if (!parent && opts.reuseDir) parent = lastParent;
    if (!parent) {
      const r = await dialog.showOpenDialog(parentWindow(), {
        title: "Wohin ausgeben?",
        buttonLabel: "Hier ausgeben",
        defaultPath: lastParent,
        properties: ["openDirectory", "createDirectory"],
      });
      if (r.canceled || !r.filePaths[0]) return null;
      parent = r.filePaths[0];
      stillOpen(s);
    }
    return runExport(s, e.sender, sessionId, parent, { ...opts, ...softwareInfo() });
  });
  handle(IPC.cancelExport, (_e, sessionId: string) => cancelExport(sessionId));
  // “Alle Einsätze ausgeben…” (export all sessions) in the overview (issue #209).
  let projectDir: string | null = null;
  handle(IPC.exportProject, async (e, sessionIds: string[], opts: ProjectExportRequest) => {
    const s = requireStore();
    let dir = typeof opts.dir === "string" && opts.dir ? opts.dir : undefined;
    if (!dir) {
      const r = await dialog.showOpenDialog(parentWindow(), {
        title: "Wohin soll der Projektordner?",
        buttonLabel: "Hier ausgeben",
        defaultPath: lastProjectParent(s),
        properties: ["openDirectory", "createDirectory"],
      });
      if (r.canceled || !r.filePaths[0]) return null;
      dir = projectDirIn(stillOpen(s), r.filePaths[0]);
    }
    const ids = Array.isArray(sessionIds) ? sessionIds.map(String) : [];
    const result = await whileOpen(s, runProjectExport(s, e.sender, ids, dir, { ...opts, ...softwareInfo() }));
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
  handle(IPC.checkFolder, async (e, dir?: string) => {
    const r = await dialog.showOpenDialog(parentWindow(), {
      title: "Ausgabeordner prüfen",
      buttonLabel: "Diesen Ordner prüfen",
      defaultPath: typeof dir === "string" && existsSync(dir) ? dir : undefined,
      properties: ["openDirectory"],
    });
    const chosen = r.filePaths[0];
    if (r.canceled || !chosen) return null;
    folderCheck?.abort();
    const ctrl = new AbortController();
    folderCheck = ctrl;
    let last = 0;
    try {
      return await verifyFolder(chosen, {
        signal: ctrl.signal,
        onProgress: (done, total) => {
          const now = Date.now();
          if (done !== 0 && done !== total && now - last < 100) return;
          last = now;
          if (!e.sender.isDestroyed()) e.sender.send(IPC.folderCheckProgress, { done, total });
        },
      });
    } catch (err) {
      if (ctrl.signal.aborted) return null;
      throw err;
    } finally {
      if (folderCheck === ctrl) folderCheck = null;
    }
  });
  handle(IPC.cancelFolderCheck, () => folderCheck?.abort());
  // Originals: check, search in a folder, relink one by one.
  handle(IPC.getFileCheckRun, () => fileCheckRunNow());
  handle(IPC.checkOriginals, (_e, sessionId: string, video: boolean) =>
    trackFileCheckRun({ sessionId, task: "checking" }, (reportProgress) =>
      checkOriginals(requireStore(), sessionId, {
        video,
        onProgress: (done, total, fileName) => reportProgress({ phase: "checking", done, total, fileName }),
      }),
    ),
  );
  handle(IPC.searchOriginals, async (_e, sessionId: string) => {
    const s = requireStore();
    const r = await dialog.showOpenDialog(parentWindow(), {
      title: "Ordner mit den Originalen wählen",
      buttonLabel: "Hier suchen",
      properties: ["openDirectory"],
    });
    const dir = r.filePaths[0];
    if (r.canceled || !dir) return null;
    stillOpen(s);
    // The run starts once the folder is chosen: while the dialog is open, nothing runs yet.
    const result = await trackFileCheckRun({ sessionId, task: "searching" }, (reportProgress) =>
      whileOpen(
        s,
        searchOriginals(s, sessionId, dir, (done, phase, fileName) =>
          reportProgress({ phase, done, total: 0, fileName }),
        ),
      ),
    );
    return { view: buildSessionView(s, sessionId), result };
  });
  handle(IPC.relinkOriginal, async (_e, sourceId: string) => {
    const s = requireStore();
    const src = s.getSource(sourceId);
    const r = await dialog.showOpenDialog(parentWindow(), {
      title: `Originaldatei für ${src.label} (${src.fileName}) wählen`,
      defaultPath: existsSync(dirname(src.originalPath)) ? dirname(src.originalPath) : undefined,
      properties: ["openFile"],
    });
    const path = r.filePaths[0];
    if (r.canceled || !path) return null;
    const sessionId = await whileOpen(s, relinkFile(stillOpen(s), sourceId, path));
    return buildSessionView(s, sessionId);
  });
  handle(IPC.showInFolder, (_e, path: string) => shell.showItemInFolder(path));
}
