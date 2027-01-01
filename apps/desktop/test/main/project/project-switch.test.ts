import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";
import { getBackups } from "@feldspur/core";
import { restoreFromWire } from "@feldspur/core/errors";
import type { BrowserWindow } from "electron";
import { IPC, type Collecting, type FileCheckRun, type IpcReply } from "../../../src/shared/api/index.ts";
import { mockWebContents } from "../../mock-webcontents.ts";

/**
 * Issue #244: if the project is switched while a file dialog is open (double-click on another file, “Öffnen mit” / open
 * with), the call afterwards does not continue with the closed project but says what happened. The same applies to
 * calls that compute for a long time and then save, and to collecting, whose run the main process ends with the project.
 */
const folder = mkdtempSync(join(tmpdir(), "feldspur-switch-"));
const electron = vi.hoisted(() => ({
  handlers: new Map<string, (...args: unknown[]) => unknown>(),
  dialog: null as null | ((dialogResult: { canceled: boolean; filePath?: string; filePaths: string[] }) => void),
  /** What the system answers when a folder is to be shown: empty once it opened, otherwise its message. */
  openPathAnswer: "",
}));

const SWITCHED = "main/open-project.projectSwitched";

let callCount = 0;
/** The development log (`handle.ts`), where the switch is expected to appear instead of in the test output. */
let log: MockInstance<typeof console.error>;

vi.mock("electron", () => ({
  app: {
    getPath: () => folder,
    getVersion: () => "0.0.0",
    isPackaged: false,
    getAppPath: () => folder,
    addRecentDocument: () => {},
  },
  ipcMain: {
    on: () => {},
    handle: (channel: string, fn: (...args: unknown[]) => unknown) => electron.handlers.set(channel, fn),
  },
  dialog: { showSaveDialog: waitForDialog, showOpenDialog: waitForDialog },
  clipboard: {},
  ClipboardItem: class {},
  shell: { openPath: async () => electron.openPathAnswer },
  powerSaveBlocker: { start: () => 0, stop: () => {}, isStarted: () => false },
}));
/**
 * Reading files for collecting, held open by the test: it ends only when its signal is cancelled, so a test can switch
 * the project while the main process is in the middle of collecting. Without a held reading, the real one runs.
 */
const heldReading = vi.hoisted(() => ({ isHeld: false, wasCancelled: false }));

vi.mock("@feldspur/media", async (importOriginal) => {
  const media = await importOriginal<typeof import("@feldspur/media")>();
  return {
    ...media,
    scanPaths: (paths: string[], options: { abortSignal?: AbortSignal }) =>
      heldReading.isHeld ? holdUntilCancelled(options.abortSignal) : media.scanPaths(paths, options),
    checkSources: (...args: Parameters<typeof media.checkSources>) =>
      heldReading.isHeld ? holdUntilCancelled(args[1]?.abortSignal) : media.checkSources(...args),
  };
});
const { registerIpc } = await import("../../../src/main/ipc/index.ts");
const { closeStore, openStore } = await import("../../../src/main/project-lifecycle/project-lifecycle.ts");
const { requireStore } = await import("../../../src/main/open-project.ts");
const { setWindow } = await import("../../../src/main/window/main-window.ts");
const { trackExportRun } = await import("../../../src/main/export/export-run.ts");
registerIpc();
// Otherwise set by the build (vite.config.ts); the export names the release date in the LIESMICH.
vi.stubGlobal("__FELDSPUR_RELEASED__", "2026-01-01");

beforeEach(() => {
  electron.dialog = null;
  log = vi.spyOn(console, "error").mockImplementation(() => {});
  openStore(join(folder, `Erstes-${++callCount}.feldspur`), { create: true });
});
afterEach(() => log.mockRestore());
afterAll(() => {
  closeStore();
  rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

describe("project switch during a file dialog", () => {
  it.each`
    call                 | channel                | args                        | picked
    ${"save change log"} | ${IPC.exportChangeLog} | ${[]}                       | ${"Protokoll.csv"}
    ${"export"}          | ${IPC.exportSession}   | ${["s1", { video: false }]} | ${"Ausgabe"}
  `("$call ends with an understandable message and writes nothing", async ({ channel, args, picked }) => {
    const chosen = join(folder, `${callCount}-${picked}`);
    // Given: the dialog is open
    const pending = call(channel, ...args);
    await vi.waitFor(() => expect(electron.dialog).not.toBeNull());
    // When: meanwhile another project is opened and then something is chosen in the dialog
    openStore(join(folder, `Zweites-${callCount}.feldspur`), { create: true });
    await answerDialog(chosen);
    // Then: the call does not continue in the old, closed project
    await expect(pending).rejects.toThrow(SWITCHED);
    expect(existsSync(chosen)).toBe(false);
    expect(log).toHaveBeenCalledWith(`[fehler] ${channel} main/open-project ${SWITCHED}`);
  });
});

describe("backing up by hand", () => {
  it("writes a backup into the backup folder without asking, kept as one made by hand", async () => {
    // When
    const backupPath = await call(IPC.createBackup);
    // Then
    expect(electron.dialog).toBeNull();
    expect(getBackups(requireStore().path)).toEqual([expect.objectContaining({ path: backupPath, kind: "manual" })]);
  });
});

describe("opening a backup as a copy", () => {
  it("leaves a file already under the copy's name as it is and says the name is taken", async () => {
    // Given: a backup, and a file under the name chosen for its copy
    const backupPath = (await call(IPC.createBackup)) as string;
    const copyPath = join(folder, `Vergeben-${callCount}.feldspur`);
    writeFileSync(copyPath, "andere Datei");
    // When
    const copying = call(IPC.openBackupCopy, { backupPath, copyPath });
    // Then
    await expect(copying).rejects.toThrow("main/ipc/backups.copyPathTaken");
    expect(readFileSync(copyPath, "utf8")).toBe("andere Datei");
  });
});

describe("showing the backup folder", () => {
  afterEach(() => (electron.openPathAnswer = ""));

  it("reports the folder when the system cannot open it", async () => {
    // Given: a system that fails to open the folder
    electron.openPathAnswer = "Failed to open path";
    // When
    const showing = call(IPC.showBackupFolder);
    // Then
    await expect(showing).rejects.toMatchObject({
      code: "main/ipc/backups.backupFolderNotShown",
      params: { path: expect.stringContaining("-Sicherungen") },
    });
  });
});

describe("project switch while a call is computing", () => {
  it("measuring the volume level names the switch instead of an error from the closed project", async () => {
    // Given: an audio recording whose volume level is being measured (the file is made up, measuring fails)
    const currentStore = requireStore();
    const source = currentStore.addSource({
      sessionId: currentStore.addSession({ title: "Testmarkt", date: "2026-09-14", place: "", extra: {} }).id,
      deviceId: null,
      sourceKind: "audio",
      fileName: "ZOOM0001.WAV",
      originalPath: join(folder, "does-not-exist", "ZOOM0001.WAV"),
      sizeBytes: 3,
      sha256: "0".repeat(64),
      durationMs: 1000,
      metadata: {},
    });
    const pending = call(IPC.measureVolumeLevel, source.id);
    // When: meanwhile another project is opened
    openStore(join(folder, `Zweites-${callCount}.feldspur`), { create: true });
    // Then: the switch counts, not what goes wrong in the old project afterwards
    await expect(pending).rejects.toThrow(SWITCHED);
    expect(log).toHaveBeenCalledWith(`[fehler] ${IPC.measureVolumeLevel} main/open-project ${SWITCHED}`);
  });
});

describe("while an export runs", () => {
  it("opens no other project and does not delete the session that is exported", async () => {
    // Given: the export of one of two sessions, whose work is still going on
    const store = requireStore();
    const addSession = (title: string) => store.addSession({ title, date: "2026-09-14", place: "", extra: {} }).id;
    const [exportedSessionId, otherSessionId] = [addSession("Wochenmarkt"), addSession("Hafen")];
    const otherProjectPath = join(folder, `Zweites-${callCount}.feldspur`);
    store.backupTo(otherProjectPath);
    setWindow({ isDestroyed: () => true, setTitle: () => {} } as unknown as BrowserWindow);
    let endExport = () => {};
    const exportRun = trackExportRun(
      { exportRunKind: "session", sessionId: exportedSessionId, projectSessions: null },
      mockWebContents(),
      () => new Promise<void>((resolve) => (endExport = resolve)),
    );
    // When, Then: the project stays, with the session that is exported
    await expect(call(IPC.openRecent, otherProjectPath)).rejects.toThrow("main/project-lifecycle.openDuringExport");
    await expect(call(IPC.deleteSession, exportedSessionId)).rejects.toThrow("main/ipc/sessions.deleteWhileExport");
    expect(requireStore()).toBe(store);
    expect(store.listSessions().map((session) => session.id)).toContain(exportedSessionId);
    // And: a session the export is not about can go
    await call(IPC.deleteSession, otherSessionId);
    // When, Then: once it is over, both work again
    endExport();
    await exportRun;
    await call(IPC.deleteSession, exportedSessionId);
    await call(IPC.openRecent, otherProjectPath);
    expect(requireStore().path).toBe(otherProjectPath);
  });
});

describe("project switch while collecting", () => {
  /** Every state of the collecting run the window was told, in order. */
  let toldCollecting: (Collecting | null)[];
  beforeEach(() => {
    toldCollecting = [];
    const sendToWindow = (channel: string, collecting: Collecting | null) => {
      if (channel === IPC.collecting) toldCollecting.push(collecting);
    };
    setWindow({ webContents: mockWebContents(sendToWindow), setTitle: () => {} } as unknown as BrowserWindow);
    heldReading.isHeld = true;
    heldReading.wasCancelled = false;
  });
  afterEach(() => (heldReading.isHeld = false));

  /** A session in the open project, to collect into. */
  const addTestSession = () =>
    requireStore().addSession({ title: "Testmarkt", date: "2026-09-14", place: "", extra: {} }).id;

  it("cancels the reading, ends the run and names the switch, so the new project can collect at once", async () => {
    // Given: collecting into a session of the first project has started
    const sessionId = addTestSession();
    const pending = call(IPC.importPaths, sessionId, [join(folder, "Rekorder")]);
    await vi.waitFor(async () => expect(await call(IPC.getCollecting)).toMatchObject({ sessionId }));
    // When: meanwhile another project is opened
    openStore(join(folder, `Zweites-${callCount}.feldspur`), { create: true });
    // Then: the reading is cancelled and the call names the switch, not a cancel the person did not ask for
    await expect(pending).rejects.toThrow(SWITCHED);
    expect(heldReading.wasCancelled).toBe(true);
    // And: the main process says the run is over, to the window and on request
    expect(toldCollecting.at(-1)).toBeNull();
    expect(await call(IPC.getCollecting)).toBeNull();
    // And: the new project has nothing of it and can start collecting right away
    expect(requireStore().listSessions()).toEqual([]);
    const sessionInNewProject = addTestSession();
    const collectingAgain = call(IPC.importPaths, sessionInNewProject, [join(folder, "Rekorder")]);
    await vi.waitFor(async () =>
      expect(await call(IPC.getCollecting)).toMatchObject({ sessionId: sessionInNewProject }),
    );
    // When: that run is cancelled, then it ends as cancelled in its own project
    await call(IPC.cancelImport, sessionInNewProject);
    await expect(collectingAgain).resolves.toMatchObject({ cancelled: expect.anything() });
  });
});

describe("project switch while the originals of the project are checked", () => {
  /** Every state of the run on originals the window was told, in order. */
  let toldFileCheckRuns: (FileCheckRun | null)[];
  beforeEach(() => {
    toldFileCheckRuns = [];
    const sendToWindow = (channel: string, fileCheckRun: FileCheckRun | null) => {
      if (channel === IPC.fileCheckRun) toldFileCheckRuns.push(fileCheckRun);
    };
    setWindow({ webContents: mockWebContents(sendToWindow), setTitle: () => {} } as unknown as BrowserWindow);
    heldReading.isHeld = true;
    heldReading.wasCancelled = false;
  });
  afterEach(() => (heldReading.isHeld = false));

  it("cancels the reading, ends the run and names the switch, so the new project can check at once", async () => {
    // Given: the check of the first project's originals has started
    const pending = call(IPC.checkProjectOriginals);
    await vi.waitFor(async () => expect(await call(IPC.getFileCheckRun)).toMatchObject({ task: "checking" }));
    // When: meanwhile another project is opened
    openStore(join(folder, `Drittes-${callCount}.feldspur`), { create: true });
    // Then: the reading is cancelled and the call names the switch
    await expect(pending).rejects.toThrow(SWITCHED);
    expect(heldReading.wasCancelled).toBe(true);
    // And: the main process says the run is over, to the window and on request
    expect(toldFileCheckRuns.at(-1)).toBeNull();
    expect(await call(IPC.getFileCheckRun)).toBeNull();
    // And: the new project can start its own check right away
    heldReading.isHeld = false;
    await expect(call(IPC.checkProjectOriginals)).resolves.toBeDefined();
  });
});

function waitForDialog() {
  return new Promise<{ canceled: boolean; filePath?: string; filePaths: string[] }>((res) => (electron.dialog = res));
}

/** Reading that waits until its signal is cancelled, then notes that and fails with the signal's reason. */
function holdUntilCancelled(abortSignal: AbortSignal | undefined) {
  return new Promise<never>((_resolve, reject) =>
    abortSignal?.addEventListener("abort", () => {
      heldReading.wasCancelled = true;
      reject(abortSignal.reason);
    }),
  );
}

/** Like the bridge: take the answer out of the envelope, throw an error in it as `FeldspurError`. */
async function call(channel: string, ...args: unknown[]) {
  const reply = (await electron.handlers.get(channel)!({ sender: mockWebContents() }, ...args)) as IpcReply<unknown>;
  if (reply.ok) return reply.value;
  throw restoreFromWire(reply.error);
}

/** Close the open dialog with this choice as soon as it has opened. */
async function answerDialog(path: string): Promise<void> {
  await vi.waitFor(() => expect(electron.dialog).not.toBeNull());
  electron.dialog!({ canceled: false, filePath: path, filePaths: [path] });
  electron.dialog = null;
}
