/**
 * Keeps a window page at full speed while something needs it: Chromium slows down the timers and the drawing of a hidden
 * or minimized window. An export draws its overlays there (`export-run.ts`), and saving before closing has a time limit
 * (`window-closing.ts`). Both can happen at once, so the page is slowed down again only when nobody needs it any more.
 */
import type { WebContents } from "electron";

/** How many need each page at full speed right now. */
const holderCounts = new WeakMap<WebContents, number>();

/**
 * Keeps a page at full speed until the returned function is called; calling it again does nothing.
 *
 * @returns Gives this hold up; the last one to do so lets Chromium slow the page down again.
 */
export function keepAtFullSpeed(webContents: WebContents): () => void {
  const holderCount = holderCounts.get(webContents) ?? 0;
  holderCounts.set(webContents, holderCount + 1);
  if (holderCount === 0 && !webContents.isDestroyed()) webContents.setBackgroundThrottling(false);
  let isHeld = true;
  return () => {
    if (!isHeld) return;
    isHeld = false;
    const remainingHolderCount = holderCounts.get(webContents)! - 1;
    holderCounts.set(webContents, remainingHolderCount);
    if (remainingHolderCount === 0 && !webContents.isDestroyed()) webContents.setBackgroundThrottling(true);
  };
}
