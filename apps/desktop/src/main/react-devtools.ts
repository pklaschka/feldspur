/**
 * React DevTools while developing (`vp run dev`, see AGENTS.md): loads the browser extension into the window, so
 * “Components” and “Profiler” appear as tabs in the window's own DevTools (menu “Development”).
 *
 * `electron-devtools-installer` fetches the extension from the Chrome Web Store on the first start and keeps it in
 * the user data folder (`extensions/`); later starts need no network. It is a devDependency and not bundled
 * (`neverBundle` in `vite.config.ts`), so the packaged app neither contains nor calls it.
 */

/** Loads the extension; without network on the first start, development goes on without it. */
export async function loadReactDevtools(): Promise<void> {
  try {
    const { installExtension, REACT_DEVELOPER_TOOLS } = await import("electron-devtools-installer");
    // The installer still calls `session.loadExtension`, which Electron reports as deprecated; harmless.
    const extension = await installExtension(REACT_DEVELOPER_TOOLS);
    console.info(`React DevTools ${extension.version} loaded`);
  } catch (error) {
    console.warn("React DevTools not loaded:", error);
  }
}
