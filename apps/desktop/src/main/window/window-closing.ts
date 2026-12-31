/**
 * Leaving what the window shows without losing what was typed last: a field saves as it is left, but a window that is
 * closed, or whose project is switched, takes no field's leave. So the main process holds the step back, asks the UI
 * to save (`IPC.windowClosing`), and goes on when it answers that all of it is saved (`IPC.windowSaved`). When saving
 * failed or no answer comes, the person decides whether to go on anyway. The counterpart in the UI is
 * `apps/desktop/src/renderer/platform/windowClosing.ts`.
 */
import { toMilliseconds } from "@feldspur/core/time";
import { app, ipcMain, powerMonitor, type BrowserWindow } from "electron";
import { IPC } from "../../shared/api/index.ts";
import { keepAtFullSpeed } from "./background-throttling.ts";

/** What the window asks and does on its way to being closed. */
export interface WindowClosingSteps {
  /** Asked first, before anything is saved: whether the window may close at all (a running export). */
  mayClose: () => boolean;
  /** Asked when not everything typed could be saved: whether the window closes anyway. */
  mayCloseUnsaved: () => boolean;
  /** Runs once it is certain that the window closes (cancels a running export). */
  beforeClosing: () => void;
}

/**
 * Has the UI save what is typed, for a step that leaves the project (another one opens).
 *
 * @param mayLoseUnsaved Asked when not everything typed could be saved: whether to go on and lose it.
 * @returns Whether to go on; `false` also while the window is already saving or asking.
 */
export type SaveBeforeLeaving = (mayLoseUnsaved: () => boolean) => Promise<boolean>;

/** One request to save, and what comes of it. */
interface SavingRequest {
  /** Asked when not everything typed could be saved: whether to go on and lose it. */
  mayLoseUnsaved: () => boolean;
  /** Told once whether to go on: everything is saved, or the person gave the rest up. */
  onDecided: (goesOn: boolean) => void;
}

/** How long the UI may take to save before the person is asked: it may hang, or the project file may be locked. */
const SAVING_LIMIT_DURATION_MS = toMilliseconds({ seconds: 5 });

/**
 * Has the UI save before `window` closes. Closing again while it saves or while a question is open does nothing.
 *
 * @returns The same saving for other steps than closing.
 */
export function saveBeforeClosing(
  window: BrowserWindow,
  { mayClose, mayCloseUnsaved, beforeClosing }: WindowClosingSteps,
): SaveBeforeLeaving {
  let state: "open" | "asking" | "saving" | "closing" = "open";
  /** Goes with question and answer, so a late answer to an earlier attempt does not count for this one. */
  let attemptNumber = 0;
  let limitTimer: NodeJS.Timeout | undefined;
  let savingRequest: SavingRequest | null = null;
  let stopKeepingAtFullSpeed = () => {};

  // Nobody there who could save: nothing typed in a page that is still loading, nothing left of a crashed one.
  const canSave = () => !window.webContents.isCrashed() && !window.webContents.isLoadingMainFrame();
  const startSaving = (request: SavingRequest) => {
    state = "saving";
    savingRequest = request;
    attemptNumber += 1;
    limitTimer = setTimeout(() => endSaving(false), SAVING_LIMIT_DURATION_MS);
    // A minimized window runs its timers once a second only, and saving takes several.
    stopKeepingAtFullSpeed = keepAtFullSpeed(window.webContents);
    window.webContents.send(IPC.windowClosing, attemptNumber);
  };
  const endSaving = (isEverythingSaved: boolean) => {
    clearTimeout(limitTimer);
    const { mayLoseUnsaved, onDecided } = savingRequest!;
    savingRequest = null;
    state = "asking";
    const goesOn = isEverythingSaved || mayLoseUnsaved();
    state = "open";
    stopKeepingAtFullSpeed();
    onDecided(goesOn);
  };
  const handleAnswer = (_event: unknown, answeredAttemptNumber: number, isEverythingSaved: boolean) => {
    if (state === "saving" && answeredAttemptNumber === attemptNumber) endSaving(isEverythingSaved);
  };
  ipcMain.on(IPC.windowSaved, handleAnswer);
  window.on("closed", () => {
    clearTimeout(limitTimer);
    ipcMain.removeListener(IPC.windowSaved, handleAnswer);
  });

  const closeAfterSaving = (goesOn: boolean) => {
    if (!goesOn) return;
    state = "closing";
    beforeClosing();
    if (!window.isDestroyed()) window.close();
  };
  window.on("close", (event) => {
    if (state === "closing") return;
    if (state !== "open") return event.preventDefault();
    state = "asking";
    const isAllowed = mayClose();
    state = "open";
    if (!isAllowed) return event.preventDefault();
    if (!canSave()) return beforeClosing();
    event.preventDefault();
    startSaving({ mayLoseUnsaved: mayCloseUnsaved, onDecided: closeAfterSaving });
  });
  return async (mayLoseUnsaved) => {
    if (state !== "open") return false;
    if (!canSave()) return true;
    return new Promise((resolve) => startSaving({ mayLoseUnsaved, onDecided: resolve }));
  };
}

/**
 * Closes `window` the usual way when the person logs off or shuts the computer down, so that what is typed is saved.
 * The system is asked to wait for it: it goes on by itself once the app has ended. macOS needs nothing here, it quits
 * the app like Cmd+Q, which closes the window. What cannot be done: a system that no longer waits (the person chose to
 * shut down anyway, or its own time limit is over) ends the app with whatever is saved by then.
 */
export function closeWhenSystemSessionEnds(window: BrowserWindow): void {
  // Not within the event: closing may ask a question, and the system waits for the event's answer.
  // Windows: neither `close` nor `before-quit` comes when the session ends.
  window.on("query-session-end", (event) => {
    event.preventDefault();
    setImmediate(() => {
      if (!window.isDestroyed()) window.close();
    });
  });
  if (process.platform !== "linux") return;
  // The type of the event is missing in Electron's own list; its documentation names `preventDefault`.
  powerMonitor.on("shutdown", ((event: Electron.Event) => {
    event.preventDefault();
    setImmediate(() => app.quit());
  }) as () => void);
}
