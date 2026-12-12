/**
 * The check or search of originals that runs, as the UI gets to know it: the main process holds the state and says it
 * in full whenever it changes, like the collecting run (`collecting.ts`). `ipc/export.ts` (a session's originals)
 * and `ipc/originals.ts` (the whole project) run their work through `trackFileCheckRun`; the UI listens
 * (`onFileCheckRun`) and can ask (`getFileCheckRun`), for example after it was reloaded.
 */
import { busy, defineErrors, type ErrorsOf } from "@feldspur/core/errors";
import { IPC, type FileCheckProgress, type FileCheckRun } from "../shared/api.ts";
import { getMainWindow } from "./state.ts";

const E = defineErrors("main/file-check-run", {
  /** A second check or search was asked for while one runs; they read the same files. */
  fileCheckRunning: busy(),
});

/** Errors of the runs on originals. */
export type FileCheckRunErrors = ErrorsOf<typeof E>;

let currentRun: FileCheckRun | null = null;
let currentController: AbortController | null = null;

/** The check or search that runs right now; `null` while none runs. */
export const getCurrentFileCheckRun = (): FileCheckRun | null => currentRun;

/** Remembers the running check or search and tells the window. */
function announceRun(next: FileCheckRun | null): void {
  currentRun = next;
  const contents = getMainWindow()?.webContents;
  if (contents && !contents.isDestroyed()) contents.send(IPC.fileCheckRun, currentRun);
}

/**
 * Runs a check or search as the one run on originals: says that it starts, passes every progress on, and says that it
 * is over, also when it fails.
 *
 * @param newRun Whose originals and what kind of run.
 * @param work The work; it reports its progress through the function it is given, and may stop early when the signal
 *   it is given is aborted (`cancelFileCheckRun`).
 * @throws `fileCheckRunning` while another run is not over yet.
 */
export async function trackFileCheckRun<T>(
  newRun: Pick<FileCheckRun, "sessionId" | "task">,
  work: (reportProgress: (progress: FileCheckProgress) => void, signal: AbortSignal) => Promise<T>,
): Promise<T> {
  if (currentRun) throw E.fileCheckRunning();
  const controller = new AbortController();
  currentController = controller;
  announceRun({ ...newRun, progress: null, cancelling: false });
  try {
    return await work((progress) => currentRun && announceRun({ ...currentRun, progress }), controller.signal);
  } finally {
    currentController = null;
    announceRun(null);
  }
}

/** Asks the running check or search to stop; a run that cannot stop early ends as usual. */
export function cancelFileCheckRun(): void {
  if (!currentRun || !currentController || currentRun.cancelling) return;
  currentController.abort();
  announceRun({ ...currentRun, cancelling: true });
}
