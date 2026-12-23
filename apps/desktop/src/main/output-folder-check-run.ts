/**
 * The check of an output folder against its checksum list (“Prüfsummen prüfen…”, issue #208) that runs, as the UI gets
 * to know it: the main process holds the state and says it in full whenever it changes, like the check of originals
 * (`file-check-run.ts`). Needs no open project and only reads. `ipc/export.ts` asks for the folder and answers with the
 * result.
 */
import { busy, defineErrors, type ErrorsOf } from "@feldspur/core/errors";
import { toMilliseconds } from "@feldspur/core/time";
import { verifyFolder, type FolderCheck } from "@feldspur/media";
import { IPC, type OutputFolderCheckRun } from "../shared/api.ts";
import { getMainWindow } from "./state.ts";

const E = defineErrors("main/output-folder-check-run", {
  /** A second check was asked for while one runs. */
  outputFolderCheckRunning: busy(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type OutputFolderCheckRunErrors = ErrorsOf<typeof E>;

let currentRun: OutputFolderCheckRun | null = null;
let currentController: AbortController | null = null;

/** The check that runs right now; null while none runs. */
export const getCurrentOutputFolderCheckRun = (): OutputFolderCheckRun | null => currentRun;

/** Many small files follow each other quickly; the window hears of them at most this often. */
const ANNOUNCEMENT_INTERVAL_DURATION_MS = toMilliseconds({ milliseconds: 100 });

/** Tells the main window the running check in full; null: it is over. */
function announceOutputFolderCheckRun(): void {
  const window = getMainWindow();
  if (!window || window.isDestroyed() || window.webContents.isDestroyed()) return;
  window.webContents.send(IPC.outputFolderCheckRun, currentRun);
}

/** @throws `outputFolderCheckRunning` while a check runs; before asking for a folder that could not be checked. */
export function requireNoOutputFolderCheck(): void {
  if (currentRun) throw E.outputFolderCheckRunning();
}

/**
 * Checks a folder as the one check that runs.
 *
 * @returns What the check found; null if it was cancelled.
 * @throws `outputFolderCheckRunning` while another check is not over yet, or that the folder has no checksum list.
 */
export async function checkOutputFolder(dir: string): Promise<FolderCheck | null> {
  requireNoOutputFolderCheck();
  const controller = new AbortController();
  currentController = controller;
  currentRun = { dir, doneCount: 0, totalCount: 0, isCancelling: false };
  announceOutputFolderCheckRun();
  let lastAnnouncedEpochMs = 0;
  try {
    return await verifyFolder(dir, {
      signal: controller.signal,
      onProgress: (doneCount, totalCount) => {
        if (currentRun) currentRun = { ...currentRun, doneCount, totalCount };
        const nowEpochMs = Date.now();
        const isStartOrEnd = doneCount === 0 || doneCount === totalCount;
        if (!isStartOrEnd && nowEpochMs - lastAnnouncedEpochMs < ANNOUNCEMENT_INTERVAL_DURATION_MS) return;
        lastAnnouncedEpochMs = nowEpochMs;
        announceOutputFolderCheckRun();
      },
    });
  } catch (error) {
    if (controller.signal.aborted) return null;
    throw error;
  } finally {
    currentController = null;
    currentRun = null;
    announceOutputFolderCheckRun();
  }
}

/** Asks the running check to stop; it is over once reading has stopped. */
export function cancelOutputFolderCheck(): void {
  if (!currentRun || !currentController || currentRun.isCancelling) return;
  currentRun = { ...currentRun, isCancelling: true };
  announceOutputFolderCheckRun();
  currentController.abort();
}
