/**
 * The check or search of originals that runs, as the UI gets to know it: the main process holds the state and says it
 * in full whenever it changes, like the collecting run (`collecting.ts`). `ipc/export.ts` (a session's originals)
 * and `ipc/originals.ts` (the whole project) run their work through `trackOriginalsRun`; the UI listens
 * (`onOriginalsRun`) and can ask (`getOriginalsRun`), for example after it was reloaded.
 */
import { busy, defineErrors, type ErrorsOf } from "@feldspur/core/errors";
import { IPC, type OriginalsProgress, type OriginalsRun } from "../shared/api.ts";
import { mainWindow } from "./state.ts";

const E = defineErrors("main/originals-run", {
  /** A second check or search was asked for while one runs; they read the same files. */
  originalsRunning: busy(),
});

/** Errors of the runs on originals. */
export type OriginalsRunErrors = ErrorsOf<typeof E>;

let currentRun: OriginalsRun | null = null;

/** The check or search that runs right now; `null` while none runs. */
export const originalsRunNow = (): OriginalsRun | null => currentRun;

/** Remembers the running check or search and tells the window. */
function announceRun(next: OriginalsRun | null): void {
  currentRun = next;
  const contents = mainWindow()?.webContents;
  if (contents && !contents.isDestroyed()) contents.send(IPC.originalsRun, currentRun);
}

/**
 * Runs a check or search as the one run on originals: says that it starts, passes every progress on, and says that it
 * is over, also when it fails.
 *
 * @param newRun Whose originals and what kind of run.
 * @param work The work; it reports its progress through the function it is given.
 * @throws `originalsRunning` while another run is not over yet.
 */
export async function trackOriginalsRun<T>(
  newRun: Omit<OriginalsRun, "progress">,
  work: (reportProgress: (progress: OriginalsProgress) => void) => Promise<T>,
): Promise<T> {
  if (currentRun) throw E.originalsRunning();
  announceRun({ ...newRun, progress: null });
  try {
    return await work((progress) => currentRun && announceRun({ ...currentRun, progress }));
  } finally {
    announceRun(null);
  }
}
