/**
 * Entry point of the main process (Electron): create the window, register the protocol for original files and all IPC
 * calls (`apps/desktop/src/main/ipc/`), accept project files from outside (argument, double click, “Open with”).
 *
 * How the app is split: the main process holds the open project (`state.ts`) and works with files, ffmpeg and the
 * project file (`packages/core`, `packages/media`). The UI (`src/renderer`) runs sandboxed in the window and reaches it
 * only via the bridge `window.feldspur` (`src/preload/preload.ts`, interface in `src/shared/api.ts`).
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { app, BrowserWindow, crashReporter, dialog, protocol } from "electron";
import { toMilliseconds } from "@feldspur/core/time";
import { pruneMontageCache, removeOutdatedWorkFolders, setLogEnabled, setToolPaths } from "@feldspur/media";
import { MEDIA_SCHEME } from "../shared/api.ts";
import type { NativeTextKey } from "../shared/native-texts.ts";
import { abortExport, isExportRunning, waitForExportRunEnd } from "./export/export-run.ts";
import { getMontageCacheRoot } from "./export/export-folder.ts";
import { createFileResponse, createUnreadableOriginalResponse } from "./material/media-response.ts";
import { resolveToolPaths } from "./tools.ts";
import { AUTO_BACKUP_CHECK_INTERVAL_DURATION_MS } from "./project/backup.ts";
import { registerIpc } from "./ipc/index.ts";
import { getNativeText, setNativeTextsListener } from "./window/native-texts.ts";
import { loadReactDevtools } from "./react-devtools.ts";
import { applyRememberedUILocale } from "./window/ui-locale.ts";
import {
  autoBackup,
  closeStore,
  getCurrentStore,
  getMainWindow,
  openStore,
  reportExternalOpenError,
  setWindow,
} from "./state.ts";
import { openProjectFromOutside, setProjectSaving } from "./project/project-switch.ts";
import { getStartWindowBackgroundColor } from "./window/window-background-color.ts";
import { closeWhenSystemSessionEnds, saveBeforeClosing } from "./window/window-closing.ts";
import { recoverWindow } from "./window/window-recovery.ts";
import { getStartWindowSizes, keepMinimumSizeWithinDisplay } from "./window/window-size.ts";

/** The texts of a question before the window closes or another project opens. */
type LeavingQuestionTexts = Record<"stayButton" | "leaveButton" | "message" | "detail", NativeTextKey>;

/** The texts of a question about a page that crashed or hangs. */
type RecoveryQuestionTexts = Record<"yesButton" | "noButton" | "message" | "detail", NativeTextKey>;

setToolPaths(
  resolveToolPaths(process.env, process.resourcesPath ?? null, process.platform === "win32" ? ".exe" : "", existsSync),
);

// Must happen before `app.whenReady()`. `stream` and `supportFetchAPI`: audio and video can be seeked, pdf.js can load
// scans (see `media-response.ts`).
protocol.registerSchemesAsPrivileged([
  {
    scheme: MEDIA_SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true },
  },
]);

// Tests: own user data folder, so that e.g. “Zuletzt geöffnet” (recent) takes nothing from the machine.
if (process.env.FELDSPUR_USER_DATA) app.setPath("userData", process.env.FELDSPUR_USER_DATA);
// While developing, a crash of a process leaves a report on this machine (`Crashpad` in the user data folder), which
// names the place in Chromium; `window-problems.log` only says that it crashed. Nothing is sent. Not in the packaged
// app: such a report holds pieces of the memory, so also of what stood in the window.
if (!app.isPackaged) crashReporter.start({ uploadToServer: false });
// Before the app is ready, and after the user data folder is set: native date fields write dates in the UI's language.
applyRememberedUILocale();

setAboutPanel();
setNativeTextsListener(setAboutPanel);

// Windows and Linux: double-clicking a project file starts the program again, with the path as an argument. If Feldspur
// is already running, the running window takes over the file instead of opening a second one. In tests (own user data
// folder) several instances run side by side.
const primaryInstance = Boolean(process.env.FELDSPUR_USER_DATA) || app.requestSingleInstanceLock();
if (!primaryInstance) app.quit();

app.on("second-instance", (_event, argv) => {
  const window = getMainWindow();
  if (window) {
    if (window.isMinimized()) window.restore();
    window.focus();
  }
  const path = argv.find((arg) => arg.endsWith(".feldspur"));
  if (path) void openProjectFromOutside(path);
});

// Work log on the console (issue #168): on during development (not packaged). UI tests with their own user data folder
// stay quiet; FELDSPUR_LOG=1 switches it on everywhere (also in the installed app), =0 off.
setLogEnabled(!app.isPackaged && !process.env.FELDSPUR_USER_DATA);

void app.whenReady().then(async () => {
  if (!primaryInstance) return;
  // Developing against the Vite server (`vp run dev`): the extension must be loaded before the window opens.
  if (getDevServerUrl()) await loadReactDevtools();
  registerMediaProtocol();
  registerIpc();
  // For tests and “Open with”: project path as an argument.
  const arg = process.argv.find((candidateArg) => candidateArg.endsWith(".feldspur"));
  let failed: unknown = null;
  if (arg)
    try {
      openStore(arg, { create: !existsSync(arg) });
    } catch (error) {
      failed = error;
    }
  createWindow();
  if (failed !== null) reportExternalOpenError(failed);
  setInterval(() => autoBackup.tick(), AUTO_BACKUP_CHECK_INTERVAL_DURATION_MS).unref();
  // Clear caches of sessions not exported for a long time; an error here does no harm.
  void pruneMontageCache(getMontageCacheRoot()).catch(() => {});
  void removeOutdatedWorkFolders().catch(() => {});
});

// macOS: open a project from the Dock (“Recent”) or by double-clicking in the Finder.
app.on("open-file", (event, path) => {
  event.preventDefault();
  // If the event arrives before startup, `whenReady` above finds the path like an argument.
  if (app.isReady()) void openProjectFromOutside(path);
  else if (path.endsWith(".feldspur") && existsSync(path)) process.argv.push(path);
});

app.on("window-all-closed", () => {
  closeStore();
  app.quit();
});

/** How long quitting waits for a cancelled export to stop ffmpeg and delete what is half written. */
const EXPORT_END_LIMIT_DURATION_MS = toMilliseconds({ seconds: 5 });

app.on("will-quit", (event) => {
  if (!isExportRunning()) return;
  event.preventDefault();
  abortExport();
  const quit = () => app.exit();
  setTimeout(quit, EXPORT_END_LIMIT_DURATION_MS);
  void waitForExportRunEnd().then(quit);
});

/**
 * The app's single window. The UI runs in the sandbox without Node; during development it comes from the Vite server
 * (`getDevServerUrl`), otherwise from `out/renderer`.
 */
function createWindow(): void {
  const window = new BrowserWindow({
    ...getStartWindowSizes(),
    title: "Feldspur",
    icon: findAppIcon(),
    backgroundColor: getStartWindowBackgroundColor(),
    webPreferences: {
      preload: join(__dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  setWindow(window);
  keepMinimumSizeWithinDisplay(window);
  window.maximize();
  const saveBeforeLeaving = saveBeforeClosing(window, {
    // Closing during an export: ask first, because closing cancels it.
    mayClose: () =>
      !isExportRunning() ||
      isLeavingConfirmed(window, {
        stayButton: "keepExporting",
        leaveButton: "cancelAndClose",
        message: "exportRunningMessage",
        detail: "exportRunningDetail",
      }),
    mayCloseUnsaved: () =>
      isLeavingConfirmed(window, {
        stayButton: "backToWindow",
        leaveButton: "closeAnyway",
        message: "closingUnsavedMessage",
        detail: "closingUnsavedDetail",
      }),
    beforeClosing: () => {
      if (isExportRunning()) abortExport();
    },
  });
  setProjectSaving(saveBeforeLeaving, () =>
    isLeavingConfirmed(window, {
      stayButton: "backToWindow",
      leaveButton: "openAnyway",
      message: "closingUnsavedMessage",
      detail: "openingUnsavedDetail",
    }),
  );
  closeWhenSystemSessionEnds(window);
  recoverWindow(window, {
    mayLoadAgain: () =>
      askInMessageBox(window, {
        yesButton: "loadWindowAgain",
        noButton: "quitApp",
        message: "windowCrashedAgainMessage",
        detail: "windowCrashedAgainDetail",
      }),
    mayGiveUpHanging: (abortSignal) =>
      askInMessageBox(
        window,
        {
          yesButton: "loadWindowAgain",
          noButton: "waitForWindow",
          message: "windowHangsMessage",
          detail: "windowHangsDetail",
        },
        abortSignal,
      ),
    onLoadedAnew: () =>
      void dialog.showMessageBox(window, {
        type: "info",
        message: getNativeText("windowRecoveredMessage"),
        detail: getNativeText("windowRecoveredDetail"),
      }),
    quit: () => app.quit(),
  });
  // No navigation away from the app, no new windows.
  window.webContents.on("will-navigate", (event) => event.preventDefault());
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  const devUrl = getDevServerUrl();
  if (devUrl) void window.loadURL(devUrl);
  else void window.loadFile(join(__dirname, "..", "renderer", "index.html"));
}

/**
 * App icon for the window (Linux/Windows) and “About Feldspur”: in the package under resources/, during development
 * from packaging/.
 */
function findAppIcon(): string | undefined {
  const candidates = [
    join(process.resourcesPath ?? "", "icon.png"),
    join(app.getAppPath(), "..", "..", "packaging", "icon.png"),
  ];
  return candidates.find((candidatePath) => existsSync(candidatePath));
}

/**
 * The address of the Vite server while developing (`vp run dev` sets `FELDSPUR_DEV_URL`), otherwise `undefined`. The
 * packaged app ignores the variable: the window has the preload's access to files and must never show a page from
 * elsewhere.
 */
function getDevServerUrl(): string | undefined {
  return app.isPackaged ? undefined : process.env.FELDSPUR_DEV_URL;
}

/** Asks in a system message box whether what `window` shows is left; staying is what Enter and Escape do. */
function isLeavingConfirmed(
  window: BrowserWindow,
  { stayButton, leaveButton, message, detail }: LeavingQuestionTexts,
): boolean {
  // The question belongs to the window and would wait unseen with a minimized one.
  if (window.isMinimized()) window.restore();
  const buttonIndex = dialog.showMessageBoxSync(window, {
    type: "warning",
    buttons: [getNativeText(stayButton), getNativeText(leaveButton)],
    defaultId: 0,
    cancelId: 0,
    message: getNativeText(message),
    detail: getNativeText(detail),
  });
  return buttonIndex === 1;
}

/** Asks in a system message box about the page of `window`; Escape means no, and so does `abortSignal`, which closes it. */
async function askInMessageBox(
  window: BrowserWindow,
  { yesButton, noButton, message, detail }: RecoveryQuestionTexts,
  abortSignal?: AbortSignal,
): Promise<boolean> {
  const { response } = await dialog.showMessageBox(window, {
    type: "warning",
    buttons: [getNativeText(yesButton), getNativeText(noButton)],
    defaultId: 0,
    cancelId: 1,
    message: getNativeText(message),
    detail: getNativeText(detail),
    ...(abortSignal && { signal: abortSignal }),
  });
  return response === 0;
}

/** Serve originals for preview and playback: only sources of the open project, only image, audio and video files. */
function registerMediaProtocol(): void {
  protocol.handle(MEDIA_SCHEME, async (request) => {
    try {
      const url = new URL(request.url);
      const id = decodeURIComponent(url.pathname.replace(/^\//, ""));
      const store = getCurrentStore();
      if (url.host !== "source" || !store) return createUnreadableOriginalResponse();
      const source = store.getSource(id);
      return createFileResponse(source.originalPath, source.fileName, request.headers.get("range"));
    } catch {
      return createUnreadableOriginalResponse();
    }
  });
}

/** The about panel; its licence line in the UI's language, once the UI has sent its texts. */
function setAboutPanel() {
  return app.setAboutPanelOptions({
    applicationName: "Feldspur",
    applicationVersion: app.getVersion(),
    copyright: `© 2026 Zuri Nimca Klaschka\n${getNativeText("aboutLicense")}`,
    website: "https://github.com/pklaschka/feldspur",
    iconPath: findAppIcon(),
  });
}
