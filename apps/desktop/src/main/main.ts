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
import { app, BrowserWindow, dialog, protocol } from "electron";
import { pruneMontageCache, setLogEnabled, setToolPaths } from "@feldspur/media";
import { MEDIA_SCHEME } from "../shared/api.ts";
import { abortExport, getMontageCacheRoot, exportRunning } from "./export.ts";
import { createFileResponse } from "./media-response.ts";
import { resolveToolPaths } from "./tools.ts";
import { AUTO_BACKUP_CHECK_MS } from "./backup.ts";
import { registerIpc } from "./ipc/index.ts";
import { loadReactDevtools } from "./react-devtools.ts";
import { autoBackup, closeStore, getCurrentStore, getMainWindow, openStore, setWindow } from "./state.ts";
import { toFeldspurError } from "@feldspur/core/errors";

/**
 * App icon for the window (Linux/Windows) and “About Feldspur”: in the package under resources/, during development
 * from packaging/.
 */
function findAppIcon(): string | undefined {
  const candidates = [
    join(process.resourcesPath ?? "", "icon.png"),
    join(app.getAppPath(), "..", "..", "packaging", "icon.png"),
  ];
  return candidates.find((p) => existsSync(p));
}

/**
 * The address of the Vite server while developing (`vp run dev` sets `FELDSPUR_DEV_URL`), otherwise `undefined`. The
 * packaged app ignores the variable: the window has the preload's access to files and must never show a page from
 * elsewhere.
 */
function getDevServerUrl(): string | undefined {
  return app.isPackaged ? undefined : process.env.FELDSPUR_DEV_URL;
}

/**
 * The app's single window. The UI runs in the sandbox without Node; during development it comes from the Vite server
 * (`getDevServerUrl`), otherwise from `out/renderer`.
 */
function createWindow(): void {
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 560,
    title: "Feldspur",
    icon: findAppIcon(),
    backgroundColor: "#f6f8f7",
    webPreferences: {
      preload: join(__dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  setWindow(window);
  window.maximize();
  // Closing during an export: ask first, because closing cancels it.
  window.on("close", (event) => {
    if (!exportRunning()) return;
    const choice = dialog.showMessageBoxSync(window, {
      type: "warning",
      buttons: ["Weiter ausgeben", "Abbrechen und schließen"],
      defaultId: 0,
      cancelId: 0,
      message: "Es läuft noch eine Ausgabe.",
      detail: "Beim Schließen bricht sie ab; die halb geschriebenen Dateien bleiben unvollständig.",
    });
    if (choice === 0) event.preventDefault();
    else abortExport();
  });
  // No navigation away from the app, no new windows.
  window.webContents.on("will-navigate", (e) => e.preventDefault());
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  const devUrl = getDevServerUrl();
  if (devUrl) void window.loadURL(devUrl);
  else void window.loadFile(join(__dirname, "..", "renderer", "index.html"));
}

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

/** Serve originals for preview and playback: only sources of the open project, only image, audio and video files. */
function registerMediaProtocol(): void {
  protocol.handle(MEDIA_SCHEME, async (request) => {
    try {
      const url = new URL(request.url);
      const id = decodeURIComponent(url.pathname.replace(/^\//, ""));
      const store = getCurrentStore();
      if (url.host !== "source" || !store) return new Response("Nicht gefunden", { status: 404 });
      const source = store.getSource(id);
      return createFileResponse(source.originalPath, source.fileName, request.headers.get("range"));
    } catch {
      return new Response("Nicht gefunden", { status: 404 });
    }
  });
}

// Tests: own user data folder, so that e.g. “Zuletzt geöffnet” (recent) takes nothing from the machine.
if (process.env.FELDSPUR_USER_DATA) app.setPath("userData", process.env.FELDSPUR_USER_DATA);

app.setAboutPanelOptions({
  applicationName: "Feldspur",
  applicationVersion: app.getVersion(),
  copyright: "© 2026 Zuri Nimca Klaschka\nLizenziert unter der EUPL-1.2",
  website: "https://github.com/pklaschka/feldspur",
  iconPath: findAppIcon(),
});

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
  const path = argv.find((a) => a.endsWith(".feldspur"));
  // Do not switch the project under a running export.
  if (!path || !existsSync(path) || exportRunning()) return;
  try {
    openStore(path, false);
  } catch (error) {
    showOpenError(error);
    return;
  }
  getMainWindow()?.webContents.reload();
});

/**
 * Text for an error on opening, for the operating system's dialog. The main process has no catalog of its own yet (it
 * comes with the export texts, implementation plan #251); until then the few sentences it shows itself live here in
 * German. Everything else is shown by the UI (`apps/desktop/src/renderer/errors/`).
 */
function openErrorText(error: unknown): string {
  const feldspurError = toFeldspurError(error, "main/main");
  switch (feldspurError.code) {
    case "main/state.cannotOpen":
      return `„${feldspurError.params.file}“ lässt sich nicht öffnen. ${feldspurError.params.problem}`;
    case "main/state.openDuringExport":
      return "Während einer Ausgabe lässt sich kein anderes Projekt öffnen.";
    case "core/db.schemaTooNew":
      return `Die Projektdatei stammt aus einer neueren Feldspur-Version (Schema ${feldspurError.params.found}, unterstützt bis ${feldspurError.params.supported}).`;
    case "core/db.migrationBackupFailed":
      return `Die Projektdatei muss für diese Feldspur-Version aktualisiert werden. Vorher ließ sich keine Sicherung anlegen (${feldspurError.params.reason}); die Datei bleibt deshalb unverändert.`;
    default:
      return `Unerwarteter Fehler (${feldspurError.message}).`;
  }
}

/** Show errors on opening outside the UI (double click, “Open with”) as a message box. */
function showOpenError(error: unknown): void {
  const dialogOptions = {
    type: "error" as const,
    message: "Projekt lässt sich nicht öffnen",
    detail: openErrorText(error),
  };
  const window = getMainWindow();
  void (window ? dialog.showMessageBox(window, dialogOptions) : dialog.showMessageBox(dialogOptions));
}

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
  const arg = process.argv.find((a) => a.endsWith(".feldspur"));
  let failed: unknown = null;
  if (arg)
    try {
      openStore(arg, !existsSync(arg));
    } catch (error) {
      failed = error;
    }
  createWindow();
  if (failed !== null) showOpenError(failed);
  setInterval(() => autoBackup.tick(), AUTO_BACKUP_CHECK_MS).unref();
  // Clear caches of sessions not exported for a long time; an error here does no harm.
  void pruneMontageCache(getMontageCacheRoot()).catch(() => {});
});

// macOS: open a project from the Dock (“Recent”) or by double-clicking in the Finder.
app.on("open-file", (event, path) => {
  event.preventDefault();
  // Do not switch the project under a running export.
  if (!path.endsWith(".feldspur") || !existsSync(path) || exportRunning()) return;
  // If the event arrives before startup, `whenReady` above finds the path like an argument.
  if (!app.isReady()) {
    process.argv.push(path);
    return;
  }
  try {
    openStore(path, false);
  } catch (error) {
    showOpenError(error);
    return;
  }
  getMainWindow()?.webContents.reload();
});

app.on("window-all-closed", () => {
  closeStore();
  app.quit();
});
