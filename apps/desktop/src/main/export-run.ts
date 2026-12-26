/**
 * The export that runs, of one session or of all, as the UI gets to know it, and how the last ones ended. The main
 * process holds both, like the check of originals (`file-check-run.ts`): `session-export.ts` and `project-export.ts`
 * run their work through `trackExportRun`, every change is said in full to the main window (`IPC.exportRun`), whichever
 * window page asked for the export, and a page that was reloaded can ask for the run and for how it ended.
 *
 * At most one runs at a time: ffmpeg and the overlays need the whole machine. Between two sessions of “Alle Einsätze
 * ausgeben” (export all sessions) it is still the same run, so nothing can come in between.
 */
import { powerSaveBlocker, type WebContents } from "electron";
import { defineBusyError, defineErrors, type ErrorsOf } from "@feldspur/core/errors";
import { toMilliseconds } from "@feldspur/core/time";
import { IPC, type ExportRun, type ProjectExportOutcome, type SessionExportOutcome } from "../shared/api.ts";
import { keepAtFullSpeed } from "./background-throttling.ts";
import { getMainWindow } from "./state.ts";

const E = defineErrors("main/export-run", {
  /** A second export was asked for while one runs. */
  exportRunning: defineBusyError(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type ExportRunErrors = ErrorsOf<typeof E>;

/** The running export with the switch that cancels it; null while none runs. */
let activeRun: { exportRun: ExportRun; controller: AbortController; lastAnnouncedEpochMs: number } | null = null;

/** Changes that follow each other quickly go to the window at most this often. */
const ANNOUNCEMENT_INTERVAL_DURATION_MS = toMilliseconds({ milliseconds: 100 });

/** The export that runs right now, always up to date; null while none runs. */
export const getCurrentExportRun = (): ExportRun | null => activeRun?.exportRun ?? null;

/** Is an export running? Then do not close without asking. */
export const isExportRunning = (): boolean => activeRun !== null;

/** Those who wait for the running export to be over (`waitForExportRunEnd`). */
let runEndListeners: (() => void)[] = [];

/** Waits until no export runs: a cancelled one still stops ffmpeg and deletes what is half written. */
export const waitForExportRunEnd = (): Promise<void> =>
  activeRun ? new Promise((resolve) => runEndListeners.push(resolve)) : Promise.resolve();

/** Session being exported right now; null while none is, also between two sessions of an export of all. */
export const getExportingSessionId = (): string | null => activeRun?.exportRun.sessionId ?? null;

/** @throws `exportRunning` while an export runs; before asking for a folder nothing could be exported into. */
export function requireNoExportRun(): void {
  if (activeRun) throw E.exportRunning();
}

/** What the work of an export is given to report how far it is, and to learn that it should stop. */
export interface ExportRunReporter {
  /** Aborted once the export is cancelled. */
  abortSignal: AbortSignal;
  /**
   * Changes the run and tells the window. `doneFraction` never goes back, whatever is reported. Once the run is over,
   * nothing changes and nothing is told any more.
   *
   * @param options.canWait The change is one of many that follow quickly: it reaches the window only if the last one
   *   was not just sent. Whoever asks for the run gets it in any case.
   */
  changeExportRun: (change: Partial<ExportRun>, options?: { canWait?: boolean }) => void;
}

/**
 * Runs an export as the one that runs: says that it starts, passes on what the work reports, and says that it is over,
 * also when it fails. How it ended must be set before the work resolves (`setSessionExportOutcome`), because the UI
 * asks for it as soon as it hears that the run is over.
 *
 * @param newRun What is exported.
 * @param webContents The window page that draws overlays and pictures.
 * @param work The export itself.
 * @throws `exportRunning` while another export is not over yet.
 */
export async function trackExportRun<T>(
  newRun: Pick<ExportRun, "exportRunKind" | "sessionId" | "projectSessions">,
  webContents: WebContents,
  work: (exportRunReporter: ExportRunReporter) => Promise<T>,
): Promise<T> {
  requireNoExportRun();
  const controller = new AbortController();
  const startedRun: NonNullable<typeof activeRun> = {
    exportRun: {
      ...newRun,
      isCancelling: false,
      exportProgress: null,
      originalsCheckCounts: null,
      doneFraction: 0,
      remainingDurationMs: null,
    },
    controller,
    lastAnnouncedEpochMs: 0,
  };
  activeRun = startedRun;
  const changeExportRun: ExportRunReporter["changeExportRun"] = (change, { canWait = false } = {}) => {
    // A report that arrives late, from work that is still winding down: the window has been told that the run is over.
    if (activeRun !== startedRun) return;
    const { exportRun } = startedRun;
    const doneFraction = Math.max(exportRun.doneFraction, change.doneFraction ?? 0);
    startedRun.exportRun = { ...exportRun, ...change, doneFraction };
    const nowEpochMs = Date.now();
    if (canWait && nowEpochMs - startedRun.lastAnnouncedEpochMs < ANNOUNCEMENT_INTERVAL_DURATION_MS) return;
    startedRun.lastAnnouncedEpochMs = nowEpochMs;
    announceExportRun(startedRun.exportRun);
  };
  let sleepAgain = () => {};
  try {
    sleepAgain = keepAwake(webContents);
    announceExportRun(startedRun.exportRun);
    return await work({ abortSignal: controller.signal, changeExportRun });
  } finally {
    sleepAgain();
    activeRun = null;
    announceExportRun(null);
    const endedListeners = runEndListeners;
    runEndListeners = [];
    for (const notifyRunEnd of endedListeners) notifyRunEnd();
  }
}

/**
 * Asks the running export to stop, whichever it is: “Abbrechen”, or the app closes. In the middle of an export of all
 * sessions it stops the whole thing. It is over once ffmpeg has stopped and unfinished files are gone.
 */
export function abortExport(): void {
  if (!activeRun || activeRun.exportRun.isCancelling) return;
  activeRun.exportRun = { ...activeRun.exportRun, isCancelling: true };
  announceExportRun(activeRun.exportRun);
  activeRun.controller.abort();
}

/** How the last export of each session ended, by session id, as far as the room still has something to say. */
const sessionExportOutcomes = new Map<string, SessionExportOutcome>();
/** How the last export of all sessions ended; null: nothing left to say. */
let lastProjectExportOutcome: ProjectExportOutcome | null = null;

/** How the last export of a session ended; null: nothing left to say. */
export const getSessionExportOutcome = (sessionId: string): SessionExportOutcome | null =>
  sessionExportOutcomes.get(sessionId) ?? null;

/** Sets how the export of a session ended, in memory only, until the next one, or until the note about it is closed. */
export function setSessionExportOutcome(sessionId: string, sessionExportOutcome: SessionExportOutcome): void {
  sessionExportOutcomes.set(sessionId, sessionExportOutcome);
}

/** Forgets how the last export of a session ended: a new one starts, or the note about it was closed. */
export function forgetSessionExportOutcome(sessionId: string): void {
  sessionExportOutcomes.delete(sessionId);
}

/** How the last export of all sessions ended; null: nothing left to say. */
export const getProjectExportOutcome = (): ProjectExportOutcome | null => lastProjectExportOutcome;

/**
 * Sets how the export of all sessions ended, in memory only; null: a new export starts, of all sessions or of one, or the dialog about
 * it was closed.
 */
export function setProjectExportOutcome(projectExportOutcome: ProjectExportOutcome | null): void {
  lastProjectExportOutcome = projectExportOutcome;
}

/** Forgets how all exports ended: they belong to the project that closes. */
export function forgetExportOutcomes(): void {
  sessionExportOutcomes.clear();
  lastProjectExportOutcome = null;
}

/** Tells the main window the running export in full; null: it is over. */
function announceExportRun(exportRun: ExportRun | null): void {
  const window = getMainWindow();
  if (!window || window.isDestroyed() || window.webContents.isDestroyed()) return;
  window.webContents.send(IPC.exportRun, exportRun);
}

/**
 * Stay awake during the export (issue #142): the computer does not go to sleep, but the screen may turn off. The UI
 * draws the overlays and would otherwise be throttled when its window is hidden or the screen is off; that is also
 * switched off for the duration of the export. Returns the cleanup.
 */
function keepAwake(webContents: WebContents): () => void {
  const blocker = powerSaveBlocker.start("prevent-app-suspension");
  const stopKeepingAtFullSpeed = keepAtFullSpeed(webContents);
  return () => {
    if (powerSaveBlocker.isStarted(blocker)) powerSaveBlocker.stop(blocker);
    stopKeepingAtFullSpeed();
  };
}
