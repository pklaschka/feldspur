/**
 * The smallest size of the app's window (`main.ts`). Every room fits into it without cutting anything off; below it
 * columns would have to go.
 */
import { screen, type BrowserWindow, type Size } from "electron";

/** The smallest window the rooms are made for, in the system's pixels at a zoom of 100 %. */
const SMALLEST_WINDOW_SIZE_PX = { width: 1280, height: 720 } as const satisfies Size;

/** The size of a window that is not maximized. */
const USUAL_WINDOW_SIZE_PX = { width: 1280, height: 800 } as const satisfies Size;

/** The sizes a new window starts with, as `BrowserWindow` takes them, for the display it opens on. */
export function getStartWindowSizes() {
  const { workAreaSize } = screen.getPrimaryDisplay();
  const minimumSize = fitIntoWorkArea(SMALLEST_WINDOW_SIZE_PX, workAreaSize);
  return {
    ...fitIntoWorkArea(USUAL_WINDOW_SIZE_PX, workAreaSize),
    minWidth: minimumSize.width,
    minHeight: minimumSize.height,
  };
}

/**
 * Keeps the smallest size of `window` within the display it is on: on one with less room than `SMALLEST_WINDOW_SIZE_PX`
 * a window held at that size would reach beyond its edge. Applies again once the window is moved to another display or
 * a display changes its resolution.
 */
export function keepMinimumSizeWithinDisplay(window: BrowserWindow): void {
  const applyMinimumSize = () => {
    if (window.isDestroyed()) return;
    const { workAreaSize } = screen.getDisplayMatching(window.getBounds());
    const { width, height } = fitIntoWorkArea(SMALLEST_WINDOW_SIZE_PX, workAreaSize);
    const [minimumWidth, minimumHeight] = window.getMinimumSize();
    if (width !== minimumWidth || height !== minimumHeight) window.setMinimumSize(width, height);
  };
  window.on("move", applyMinimumSize);
  screen.on("display-metrics-changed", applyMinimumSize);
  window.once("closed", () => screen.off("display-metrics-changed", applyMinimumSize));
}

/** `windowSize`, no larger than the room a display leaves between menu bar, Dock and task bar. */
function fitIntoWorkArea(windowSize: Size, workAreaSize: Size): Size {
  return {
    width: Math.min(windowSize.width, workAreaSize.width),
    height: Math.min(windowSize.height, workAreaSize.height),
  };
}
