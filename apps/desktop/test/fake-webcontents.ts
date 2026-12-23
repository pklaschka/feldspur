/**
 * Test helper for the export tests (`export-*.test.ts`, `project-export.test.ts`, `project-switch.test.ts`): stands in for the window to which
 * the main process sends progress and requests.
 */
import { EventEmitter } from "node:events";
import type { BrowserWindow, WebContents } from "electron";
import { IPC, type OutputRun } from "../src/shared/api.ts";

/** Stand-in for the UI: receives messages and knows the events the export listens to. */
export function fakeWebContents(send: (channel: string, ...args: never[]) => unknown = () => {}): WebContents {
  let throttling = true;
  return Object.assign(new EventEmitter(), {
    send,
    isDestroyed: () => false,
    getBackgroundThrottling: () => throttling,
    setBackgroundThrottling: (on: boolean) => (throttling = on),
  }) as unknown as WebContents;
}

/**
 * Makes a stand-in the app's main window, which hears of the running export.
 *
 * @param setWindow From `main/state.ts`, which a test imports only once Electron is replaced.
 * @param onOutputRun Told what the main process says about the run; null: it is over.
 * @param onRequest Told every other message, such as the request for overlays.
 * @returns The window's page and everything that was said about the run, in order.
 */
export function openOutputWindow(
  setWindow: (window: BrowserWindow) => void,
  onOutputRun: (outputRun: OutputRun | null) => void = () => {},
  onRequest: (channel: string, ...args: never[]) => unknown = () => {},
): { webContents: WebContents; outputRuns: (OutputRun | null)[] } {
  const outputRuns: (OutputRun | null)[] = [];
  const webContents = fakeWebContents((channel: string, ...args: never[]) => {
    if (channel !== IPC.outputRun) return onRequest(channel, ...args);
    const [outputRun] = args as unknown as [OutputRun | null];
    outputRuns.push(outputRun);
    onOutputRun(outputRun);
  });
  setWindow({ isDestroyed: () => false, webContents } as unknown as BrowserWindow);
  return { webContents, outputRuns };
}

/** The UI's page is loaded anew, as Electron says it. */
export function reloadPage(webContents: WebContents): void {
  webContents.emit("did-start-navigation", { isMainFrame: true, isSameDocument: false });
}
