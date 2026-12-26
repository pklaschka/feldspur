/**
 * The outdated page of the window: “page” is the web page the window shows (the UI, `BrowserWindow.webContents`), and it
 * is outdated once the project it was loaded for is no longer the open one. Opening a file from outside, or giving up
 * what could not be saved, loads the page anew; until then the old one is still there, and calls it had sent may still
 * wait. A copy of a project has the same ids, so such a call would change the project that is open by now.
 * `ipc/handle.ts` therefore leaves the calls of an outdated page unanswered.
 */
import type { BrowserWindow } from "electron";

let isWindowPageOutdated = false;

/**
 * Loads the window's page anew for the project that is open by now; the old page changes nothing any more.
 */
export function replaceOutdatedWindowPage(window: BrowserWindow): void {
  if (isWindowPageOutdated) return;
  isWindowPageOutdated = true;
  // From here on every call comes from the new page.
  window.webContents.once("did-navigate", () => {
    isWindowPageOutdated = false;
  });
  // After the running call, if one switched the project, has answered.
  setImmediate(() => {
    if (!window.isDestroyed()) window.webContents.reload();
  });
}

/** Whether the calls coming in are from a page whose project is no longer open. */
export function isCalledByOutdatedWindowPage(): boolean {
  return isWindowPageOutdated;
}
