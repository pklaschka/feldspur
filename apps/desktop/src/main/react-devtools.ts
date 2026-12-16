/**
 * React DevTools while developing (`vp run dev`, see AGENTS.md): loads the browser extension into the window, so
 * “Components” and “Profiler” appear as tabs in the window's own DevTools (menu “Development”).
 *
 * `electron-devtools-installer` fetches the extension from the Chrome Web Store on the first start and keeps it in
 * the user data folder (`extensions/`); later starts need no network. It is a devDependency and not bundled
 * (`neverBundle` in `vite.config.ts`), so the packaged app neither contains nor calls it.
 */

import { session as electronSession } from "electron";
import { toMilliseconds } from "@feldspur/core/time";

/**
 * How long the window waits for the extension at most. The first start downloads it, and a stalled connection must
 * not keep the window from opening; later starts load it from disk in well under a second.
 */
const WAIT_SECONDS = 15;
/** The same as a duration. */
const WAIT_DURATION_MS = toMilliseconds({ seconds: WAIT_SECONDS });

/**
 * Loads the extension; without network on the first start, or when it takes longer than `WAIT_DURATION_MS`, development goes
 * on without it.
 *
 * Resolves only once the extension's service worker runs: the worker registers the script that announces React to the
 * panel, and a page loaded before that shows “this page doesn't have React” until it is reloaded.
 */
export async function loadReactDevtools(): Promise<void> {
  const late = new Promise<"late">((resolve) => setTimeout(resolve, WAIT_DURATION_MS, "late").unref());
  if ((await Promise.race([install(), late])) === "late") {
    console.warn(`React DevTools not loaded within ${WAIT_SECONDS} s; reload the window once they are there`);
  }
}

/** Installs and starts the extension; reports a failure instead of throwing it. */
async function install(): Promise<void> {
  try {
    const { installExtension, REACT_DEVELOPER_TOOLS } = await import("electron-devtools-installer");
    // The installer still calls `session.loadExtension`, which Electron reports as deprecated; harmless.
    const extension = await installExtension(REACT_DEVELOPER_TOOLS);
    await electronSession.defaultSession.serviceWorkers.startWorkerForScope(extension.url);
    console.info(`React DevTools ${extension.version} loaded`);
  } catch (error) {
    console.warn("React DevTools not loaded:", error);
  }
}
