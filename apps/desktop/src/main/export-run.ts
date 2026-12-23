/**
 * The export that runs, of one session or of all, as the UI gets to know it, and how the last ones ended. The main
 * process holds both, like the check of originals (`file-check-run.ts`): `export.ts` and `project-export.ts` run their
 * work through `trackOutputRun`, every change is said in full to the main window (`IPC.outputRun`), whichever window
 * page asked for the export, and a page that was reloaded can ask for the run and for how it ended.
 *
 * At most one runs at a time: ffmpeg and the overlays need the whole machine. Between two sessions of “Alle Einsätze
 * ausgeben” (export all sessions) it is still the same run, so nothing can come in between.
 */
import { powerSaveBlocker, type WebContents } from "electron";
import { busy, defineErrors, type ErrorsOf } from "@feldspur/core/errors";
import { toMilliseconds } from "@feldspur/core/time";
import { IPC, type OutputRun, type ProjectExportResult, type SessionOutputOutcome } from "../shared/api.ts";
import { getMainWindow } from "./state.ts";

const E = defineErrors("main/export-run", {
  /** A second export was asked for while one runs. */
  exportRunning: busy(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type ExportRunErrors = ErrorsOf<typeof E>;

/** The running export with the switch that cancels it; null while none runs. */
let activeRun: { outputRun: OutputRun; controller: AbortController; lastAnnouncedEpochMs: number } | null = null;

/** Changes that follow each other quickly go to the window at most this often. */
const ANNOUNCEMENT_INTERVAL_DURATION_MS = toMilliseconds({ milliseconds: 100 });

/** The export that runs right now, always up to date; null while none runs. */
export const getCurrentOutputRun = (): OutputRun | null => activeRun?.outputRun ?? null;

/** Is an export running? Then do not close without asking. */
export const isExportRunning = (): boolean => activeRun !== null;

/** Session being exported right now; null while none is, also between two sessions of an export of all. */
export const getExportingSessionId = (): string | null => activeRun?.outputRun.sessionId ?? null;

/** @throws `exportRunning` while an export runs; before asking for a folder nothing could be exported into. */
export function requireNoOutputRun(): void {
  if (activeRun) throw E.exportRunning();
}

/** Tells the main window the running export in full; null: it is over. */
function announceOutputRun(outputRun: OutputRun | null): void {
  const window = getMainWindow();
  if (!window || window.isDestroyed() || window.webContents.isDestroyed()) return;
  window.webContents.send(IPC.outputRun, outputRun);
}

/** What the work of an export is given to report how far it is, and to learn that it should stop. */
export interface OutputRunReporter {
  /** Aborted once the export is cancelled. */
  signal: AbortSignal;
  /**
   * Changes the run and tells the window. `doneFraction` never goes back, whatever is reported.
   *
   * @param options.canWait The change is one of many that follow quickly: it reaches the window only if the last one
   *   was not just sent. Whoever asks for the run gets it in any case.
   */
  changeOutputRun: (change: Partial<OutputRun>, options?: { canWait?: boolean }) => void;
}

/**
 * Stay awake during the export (issue #142): the computer does not go to sleep, but the screen may turn off. The UI
 * draws the overlays and would otherwise be throttled when its window is hidden or the screen is off; that is also
 * switched off for the duration of the export. Returns the cleanup.
 */
function keepAwake(webContents: WebContents): () => void {
  const blocker = powerSaveBlocker.start("prevent-app-suspension");
  const wasThrottled = webContents.isDestroyed() ? null : webContents.getBackgroundThrottling();
  if (wasThrottled) webContents.setBackgroundThrottling(false);
  return () => {
    if (powerSaveBlocker.isStarted(blocker)) powerSaveBlocker.stop(blocker);
    if (wasThrottled && !webContents.isDestroyed()) webContents.setBackgroundThrottling(true);
  };
}

/**
 * Runs an export as the one that runs: says that it starts, passes on what the work reports, and says that it is over,
 * also when it fails. How it ended must be kept before the work resolves (`keepSessionOutputOutcome`), because the UI
 * asks for it as soon as it hears that the run is over.
 *
 * @param newRun What is exported.
 * @param webContents The window page that draws overlays and stills.
 * @param work The export itself.
 * @throws `exportRunning` while another export is not over yet.
 */
export async function trackOutputRun<T>(
  newRun: Pick<OutputRun, "kind" | "sessionId" | "projectSessions">,
  webContents: WebContents,
  work: (outputRunReporter: OutputRunReporter) => Promise<T>,
): Promise<T> {
  requireNoOutputRun();
  const controller = new AbortController();
  const startedRun: NonNullable<typeof activeRun> = {
    outputRun: {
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
  const changeOutputRun: OutputRunReporter["changeOutputRun"] = (change, { canWait = false } = {}) => {
    const { outputRun } = startedRun;
    const doneFraction = Math.max(outputRun.doneFraction, change.doneFraction ?? 0);
    startedRun.outputRun = { ...outputRun, ...change, doneFraction };
    const nowEpochMs = Date.now();
    if (canWait && nowEpochMs - startedRun.lastAnnouncedEpochMs < ANNOUNCEMENT_INTERVAL_DURATION_MS) return;
    startedRun.lastAnnouncedEpochMs = nowEpochMs;
    announceOutputRun(startedRun.outputRun);
  };
  let sleepAgain = () => {};
  try {
    sleepAgain = keepAwake(webContents);
    announceOutputRun(startedRun.outputRun);
    return await work({ signal: controller.signal, changeOutputRun });
  } finally {
    sleepAgain();
    activeRun = null;
    announceOutputRun(null);
  }
}

/**
 * Asks the running export to stop, whichever it is: “Abbrechen”, or the app closes. In the middle of an export of all
 * sessions it stops the whole thing. It is over once ffmpeg has stopped and unfinished files are gone.
 */
export function abortExport(): void {
  if (!activeRun || activeRun.outputRun.isCancelling) return;
  activeRun.outputRun = { ...activeRun.outputRun, isCancelling: true };
  announceOutputRun(activeRun.outputRun);
  activeRun.controller.abort();
}

/** How the last export of each session ended, by session id, as far as the room still has something to say. */
const sessionOutputOutcomes = new Map<string, SessionOutputOutcome>();
/** How the last export of all sessions ended; null: nothing left to say. */
let projectOutputOutcome: ProjectExportResult | null = null;

/** How the last export of a session ended; null: nothing left to say. */
export const getSessionOutputOutcome = (sessionId: string): SessionOutputOutcome | null =>
  sessionOutputOutcomes.get(sessionId) ?? null;

/** Keeps how the export of a session ended until the next one, or until the note about it is closed. */
export function keepSessionOutputOutcome(sessionId: string, sessionOutputOutcome: SessionOutputOutcome): void {
  sessionOutputOutcomes.set(sessionId, sessionOutputOutcome);
}

/** Forgets how the last export of a session ended: a new one starts, or the note about it was closed. */
export function forgetSessionOutputOutcome(sessionId: string): void {
  sessionOutputOutcomes.delete(sessionId);
}

/** How the last export of all sessions ended; null: nothing left to say. */
export const getProjectOutputOutcome = (): ProjectExportResult | null => projectOutputOutcome;

/** Keeps how the export of all sessions ended; null: a new one starts, or the dialog about it was closed. */
export function keepProjectOutputOutcome(projectExportResult: ProjectExportResult | null): void {
  projectOutputOutcome = projectExportResult;
}

/** Forgets how all exports ended: they belong to the project that closes. */
export function forgetOutputOutcomes(): void {
  sessionOutputOutcomes.clear();
  projectOutputOutcome = null;
}
