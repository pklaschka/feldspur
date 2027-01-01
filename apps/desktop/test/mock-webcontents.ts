/**
 * Test helper for the export tests (`export-*.test.ts`, `project-export.test.ts`, `project-switch.test.ts`): stands in
 * for the window to which the main process sends progress and requests.
 */
import { EventEmitter } from "node:events";
import type { BrowserWindow, WebContents } from "electron";
import { IPC, type ExportRun } from "../src/shared/api/index.ts";

/** Stand-in for the UI: receives messages and knows the events the export listens to. */
export function mockWebContents(send: (channel: string, ...args: never[]) => unknown = () => {}): WebContents {
  let throttling = true;
  return Object.assign(new EventEmitter(), {
    send,
    isDestroyed: () => false,
    getBackgroundThrottling: () => throttling,
    setBackgroundThrottling: (on: boolean) => (throttling = on),
  }) as unknown as WebContents;
}

/**
 * Makes a stand-in the app's main window, which is told of the running export.
 *
 * @param setWindow From `main/window/main-window.ts`, which a test imports only once Electron is replaced.
 * @param onExportRun Told what the main process says about the run; null: it is over.
 * @param onRequest Told every other message, such as the request for overlays.
 * @returns The window's page and everything that was said about the run, in order.
 */
export function openExportWindow(
  setWindow: (window: BrowserWindow) => void,
  onExportRun: (exportRun: ExportRun | null) => void = () => {},
  onRequest: (channel: string, ...args: never[]) => unknown = () => {},
): { webContents: WebContents; exportRuns: (ExportRun | null)[] } {
  const exportRuns: (ExportRun | null)[] = [];
  const webContents = mockWebContents((channel: string, ...args: never[]) => {
    if (channel !== IPC.exportRun) return onRequest(channel, ...args);
    const [exportRun] = args as unknown as [ExportRun | null];
    exportRuns.push(exportRun);
    onExportRun(exportRun);
  });
  setWindow({ isDestroyed: () => false, webContents } as unknown as BrowserWindow);
  return { webContents, exportRuns };
}

/** Reports that the UI's page is reloading, with the event Electron sends for it. */
export function reloadPage(webContents: WebContents): void {
  webContents.emit("did-start-navigation", { isMainFrame: true, isSameDocument: false });
}
