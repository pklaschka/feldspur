/**
 * The audio analysis that runs, as the UI gets to know it: the main process holds the state and says it in full
 * whenever it changes, so no window has to piece it together from single reports (like the collecting run,
 * `collecting.ts`). `ipc/sync.ts` does the analysing and reports here; the UI listens (`onAnalysisRun`) and can ask
 * (`getAnalysisRun`), for example after it was reloaded.
 */
import { IPC, type AnalysisRun } from "../shared/api/index.ts";
import { getMainWindow } from "./window/index.ts";

let currentRun: AnalysisRun | null = null;

/**
 * Remembers the running audio analysis and tells the window.
 *
 * @param next The new state in full, `null` once the analysis is over, or a function from the current state (for a
 *   change that only applies while one runs).
 */
export function reportAnalysisRun(next: AnalysisRun | null | ((now: AnalysisRun) => AnalysisRun)): void {
  if (typeof next === "function") {
    if (!currentRun) return;
    currentRun = next(currentRun);
  } else currentRun = next;
  const contents = getMainWindow()?.webContents;
  if (contents && !contents.isDestroyed()) contents.send(IPC.analysisRun, currentRun);
}

/** The audio analysis that runs right now; `null` while none runs. */
export function getCurrentAnalysisRun(): AnalysisRun | null {
  return currentRun;
}
