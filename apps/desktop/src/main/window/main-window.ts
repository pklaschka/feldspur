/** The app's one window. */
import type { BrowserWindow } from "electron";

/** The app's one window; null before it is created. */
let mainWindow: BrowserWindow | null = null;

/** The main window; null before it is created (project file as an argument at startup). */
export function getMainWindow(): BrowserWindow | null {
  return mainWindow;
}

/** The main window as parent for dialogs. */
export function getParentWindow(): BrowserWindow {
  return mainWindow!;
}

/** Takes the main window once `main.ts` has created it. */
export function setWindow(createdWindow: BrowserWindow): void {
  mainWindow = createdWindow;
}
