/**
 * Closing the window without losing what was typed last: a field saves as it is left, but a window that is closed
 * takes no field's leave. So the main process holds the closing back, asks the UI to save (`IPC.windowClosing`), and
 * closes when it answers that all of it is saved (`IPC.windowSaved`). When saving failed or no answer comes, the person
 * decides whether the window closes anyway. The counterpart in the UI is
 * `apps/desktop/src/renderer/platform/windowClosing.ts`.
 */
import { ipcMain, type BrowserWindow } from "electron";
import { IPC } from "../shared/api.ts";

/** How long the UI may take to save before the person is asked: it may hang, or the project file may be locked. */
const SAVING_LIMIT_DURATION_MS = 5000;

/** What the window asks and does on its way to being closed. */
export interface WindowClosingSteps {
  /** Asked first, before anything is saved: whether the window may close at all (a running export). */
  mayClose: () => boolean;
  /** Asked when not everything typed could be saved: whether the window closes anyway. */
  mayCloseUnsaved: () => boolean;
  /** Runs once it is certain that the window closes (cancels a running export). */
  beforeClosing: () => void;
}

/** Has the UI save before `window` closes. Closing again while it saves or while a question is open does nothing. */
export function saveBeforeClosing(
  window: BrowserWindow,
  { mayClose, mayCloseUnsaved, beforeClosing }: WindowClosingSteps,
): void {
  let state: "open" | "asking" | "saving" | "closing" = "open";
  /** Goes with question and answer, so a late answer to an earlier attempt does not count for this one. */
  let attemptNumber = 0;
  let limitTimer: NodeJS.Timeout | undefined;

  /** Closes the window, or leaves it open when the person says so. */
  const endSaving = (isEverythingSaved: boolean) => {
    clearTimeout(limitTimer);
    state = "asking";
    if (!isEverythingSaved && !mayCloseUnsaved()) {
      state = "open";
      window.webContents.setBackgroundThrottling(true);
      return;
    }
    state = "closing";
    beforeClosing();
    if (!window.isDestroyed()) window.close();
  };
  const handleAnswer = (_event: unknown, answeredAttemptNumber: number, isEverythingSaved: boolean) => {
    if (state === "saving" && answeredAttemptNumber === attemptNumber) endSaving(isEverythingSaved);
  };
  ipcMain.on(IPC.windowSaved, handleAnswer);
  window.on("closed", () => {
    clearTimeout(limitTimer);
    ipcMain.removeListener(IPC.windowSaved, handleAnswer);
  });

  window.on("close", (event) => {
    if (state === "closing") return;
    if (state !== "open") return event.preventDefault();
    state = "asking";
    const isAllowed = mayClose();
    state = "open";
    if (!isAllowed) return event.preventDefault();
    // Nobody there who could save: nothing typed in a page that is still loading, nothing left of a crashed one.
    if (window.webContents.isCrashed() || window.webContents.isLoadingMainFrame()) return beforeClosing();
    event.preventDefault();
    state = "saving";
    attemptNumber += 1;
    limitTimer = setTimeout(() => endSaving(false), SAVING_LIMIT_DURATION_MS);
    // A minimized window runs its timers once a second only, and saving takes several.
    window.webContents.setBackgroundThrottling(false);
    window.webContents.send(IPC.windowClosing, attemptNumber);
  });
}
