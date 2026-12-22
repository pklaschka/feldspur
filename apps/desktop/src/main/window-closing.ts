/**
 * Closing the window without losing what was typed last: a field saves as it is left, but a window that is closed
 * takes no field's leave. So the main process holds the closing back once, asks the UI to save (`IPC.windowClosing`),
 * and closes when it answers (`IPC.windowSaved`). The counterpart in the UI is
 * `apps/desktop/src/renderer/platform/windowClosing.ts`.
 */
import { ipcMain, type BrowserWindow } from "electron";
import { IPC } from "../shared/api.ts";

/** How long the UI may take to save before the window closes anyway: it may hang, crash or not be loaded. */
const SAVING_LIMIT_DURATION_MS = 5000;

/**
 * Has the UI save before `window` closes.
 *
 * @param mayClose Asked first, once per attempt: whether the window may close at all (a running export asks the
 *   person). `false` keeps it open.
 */
export function saveBeforeClosing(window: BrowserWindow, mayClose: () => boolean): void {
  let state: "open" | "saving" | "saved" = "open";
  const closeNow = () => {
    if (state !== "saving") return;
    state = "saved";
    if (!window.isDestroyed()) window.close();
  };
  window.on("close", (event) => {
    if (state === "saved") return;
    if (state === "saving" || !mayClose()) return event.preventDefault();
    if (window.webContents.isCrashed()) return;
    event.preventDefault();
    state = "saving";
    const limitTimer = setTimeout(closeNow, SAVING_LIMIT_DURATION_MS);
    ipcMain.once(IPC.windowSaved, () => {
      clearTimeout(limitTimer);
      closeNow();
    });
    window.webContents.send(IPC.windowClosing);
  });
}
