/**
 * The check of an export folder against its checksum list (“Prüfsummen einer Ausgabe prüfen…”, issue #208) that runs, as the UI gets
 * to know it: the main process holds the state and says it in full whenever it changes, like the check of originals
 * (`file-check-run.ts`). Needs no open project and only reads. `ipc/export.ts` asks for the folder and answers with the
 * result.
 */
import { defineBusyError, defineErrors, type ErrorsOf } from "@feldspur/core/errors";
import { toMilliseconds } from "@feldspur/core/time";
import { verifyFolder, type FolderCheck } from "@feldspur/media";
import { IPC, type ExportFolderCheckRun } from "../../shared/api/index.ts";
import { getMainWindow } from "../window/index.ts";

const E = defineErrors("main/export-folder-check-run", {
  /** A second check was asked for while one runs. */
  exportFolderCheckRunning: defineBusyError(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type ExportFolderCheckRunErrors = ErrorsOf<typeof E>;

/** Many small files follow each other quickly; the window is told at most this often. */
const ANNOUNCEMENT_INTERVAL_DURATION_MS = toMilliseconds({ milliseconds: 100 });

let currentRun: ExportFolderCheckRun | null = null;
let currentController: AbortController | null = null;

/** The check that runs right now; null while none runs. */
export function getCurrentExportFolderCheckRun(): ExportFolderCheckRun | null {
  return currentRun;
}

/** @throws `exportFolderCheckRunning` while a check runs; before asking for a folder that could not be checked. */
export function requireNoExportFolderCheck(): void {
  if (currentRun) throw E.exportFolderCheckRunning();
}

/**
 * Checks a folder as the one check that runs.
 *
 * @returns What the check found; null if it was cancelled.
 * @throws `exportFolderCheckRunning` while another check is not over yet, or that the folder has no checksum list.
 */
export async function checkExportFolder(folder: string): Promise<FolderCheck | null> {
  requireNoExportFolderCheck();
  const controller = new AbortController();
  currentController = controller;
  currentRun = { folder, doneCount: 0, totalCount: 0, isCancelling: false };
  announceExportFolderCheckRun();
  let lastAnnouncedEpochMs = 0;
  try {
    return await verifyFolder(folder, {
      abortSignal: controller.signal,
      onProgress: (doneCount, totalCount) => {
        if (currentRun) currentRun = { ...currentRun, doneCount, totalCount };
        const nowEpochMs = Date.now();
        const isStartOrEnd = doneCount === 0 || doneCount === totalCount;
        if (!isStartOrEnd && nowEpochMs - lastAnnouncedEpochMs < ANNOUNCEMENT_INTERVAL_DURATION_MS) return;
        lastAnnouncedEpochMs = nowEpochMs;
        announceExportFolderCheckRun();
      },
    });
  } catch (error) {
    if (controller.signal.aborted) return null;
    throw error;
  } finally {
    currentController = null;
    currentRun = null;
    announceExportFolderCheckRun();
  }
}

/** Asks the running check to stop; it is over once reading has stopped. */
export function cancelExportFolderCheck(): void {
  if (!currentRun || !currentController || currentRun.isCancelling) return;
  currentRun = { ...currentRun, isCancelling: true };
  announceExportFolderCheckRun();
  currentController.abort();
}

/** Tells the main window the running check in full; null: it is over. */
function announceExportFolderCheckRun(): void {
  const window = getMainWindow();
  if (!window || window.isDestroyed() || window.webContents.isDestroyed()) return;
  window.webContents.send(IPC.exportFolderCheckRun, currentRun);
}
