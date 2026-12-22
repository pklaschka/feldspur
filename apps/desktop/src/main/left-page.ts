/**
 * The page of a project that was just left. Opening a file from outside, or giving up what could not be saved, loads
 * the page anew; until then the old page is still there, and calls it had sent may still wait. A copy of a project has
 * the same ids, so such a call would change the project that is open by now. `ipc/handle.ts` therefore leaves the
 * calls of a left page unanswered.
 */
import type { BrowserWindow } from "electron";

let isPageLeft = false;

/** Whether the calls coming in are from a page whose project is no longer open. */
export const isCalledByLeftPage = (): boolean => isPageLeft;

/**
 * Loads the window's page anew for the project that is open by now; the old page changes nothing any more.
 */
export function replaceLeftPage(window: BrowserWindow): void {
  if (isPageLeft) return;
  isPageLeft = true;
  // From here on every call comes from the new page.
  window.webContents.once("did-navigate", () => {
    isPageLeft = false;
  });
  // After the running call, if one switched the project, has answered.
  setImmediate(() => {
    if (!window.isDestroyed()) window.webContents.reload();
  });
}
