import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";
import { getBackups } from "@feldspur/core";
import { restoreFromWire } from "@feldspur/core/errors";
import { IPC, type IpcReply } from "../src/shared/api.ts";
import { fakeWebContents } from "./fake-webcontents.ts";

/**
 * Issue #244: if the project is switched while a file dialog is open (double-click on another file, “Öffnen mit” / open
 * with), the call afterwards does not continue with the closed project but says what happened. The same applies to
 * calls that compute for a long time and then save.
 */
const dir = mkdtempSync(join(tmpdir(), "feldspur-switch-"));
const electron = vi.hoisted(() => ({
  handlers: new Map<string, (...args: unknown[]) => unknown>(),
  dialog: null as null | ((dialogResult: { canceled: boolean; filePath?: string; filePaths: string[] }) => void),
  /** What the system answers when a folder is to be shown: empty once it opened, otherwise its message. */
  openPathAnswer: "",
}));
const waitForDialog = () =>
  new Promise<{ canceled: boolean; filePath?: string; filePaths: string[] }>((res) => (electron.dialog = res));
vi.mock("electron", () => ({
  app: {
    getPath: () => dir,
    getVersion: () => "0.0.0",
    isPackaged: false,
    getAppPath: () => dir,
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
const { registerIpc } = await import("../src/main/ipc/index.ts");
const { closeStore, openStore, requireStore } = await import("../src/main/state.ts");
registerIpc();
// Otherwise set by the build (vite.config.ts); the export names the release date in the LIESMICH.
vi.stubGlobal("__FELDSPUR_RELEASED__", "2026-01-01");

/** Like the bridge: take the answer out of the envelope, throw an error in it as `FeldspurError`. */
const call = async (channel: string, ...args: unknown[]) => {
  const reply = (await electron.handlers.get(channel)!({ sender: fakeWebContents() }, ...args)) as IpcReply<unknown>;
  if (reply.ok) return reply.value;
  throw restoreFromWire(reply.error);
};

/** Close the open dialog with this choice as soon as it has opened. */
async function answerDialog(path: string): Promise<void> {
  await vi.waitFor(() => expect(electron.dialog).not.toBeNull());
  electron.dialog!({ canceled: false, filePath: path, filePaths: [path] });
  electron.dialog = null;
}

let callCount = 0;
/** The development log (`handle.ts`), where the switch is expected to appear instead of in the test output. */
let log: MockInstance<typeof console.error>;
beforeEach(() => {
  electron.dialog = null;
  log = vi.spyOn(console, "error").mockImplementation(() => {});
  openStore(join(dir, `Erstes-${++callCount}.feldspur`), { create: true });
});
afterEach(() => log.mockRestore());
afterAll(() => {
  closeStore();
  rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

const SWITCHED = "main/state.projectSwitched";

describe("project switch during a file dialog", () => {
  it.each`
    call                 | channel                | args                        | picked
    ${"save change log"} | ${IPC.exportChangeLog} | ${[]}                       | ${"Protokoll.csv"}
    ${"export"}          | ${IPC.exportSession}   | ${["s1", { video: false }]} | ${"Ausgabe"}
  `("$call ends with an understandable message and writes nothing", async ({ channel, args, picked }) => {
    const chosen = join(dir, `${callCount}-${picked}`);
    // Given: the dialog is open
    const pending = call(channel, ...args);
    await vi.waitFor(() => expect(electron.dialog).not.toBeNull());
    // When: meanwhile another project is opened and then something is chosen in the dialog
    openStore(join(dir, `Zweites-${callCount}.feldspur`), { create: true });
    await answerDialog(chosen);
    // Then: the call does not continue in the old, closed project
    await expect(pending).rejects.toThrow(SWITCHED);
    expect(existsSync(chosen)).toBe(false);
    expect(log).toHaveBeenCalledWith(`[fehler] ${channel} main/state ${SWITCHED}`);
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
    const copyPath = join(dir, `Vergeben-${callCount}.feldspur`);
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
      kind: "audio",
      fileName: "ZOOM0001.WAV",
      originalPath: join(dir, "does-not-exist", "ZOOM0001.WAV"),
      sizeBytes: 3,
      sha256: "0".repeat(64),
      durationMs: 1000,
      metadata: {},
    });
    const pending = call(IPC.measureVolumeLevel, source.id);
    // When: meanwhile another project is opened
    openStore(join(dir, `Zweites-${callCount}.feldspur`), { create: true });
    // Then: the switch counts, not what goes wrong in the old project afterwards
    await expect(pending).rejects.toThrow(SWITCHED);
    expect(log).toHaveBeenCalledWith(`[fehler] ${IPC.measureVolumeLevel} main/state ${SWITCHED}`);
  });
});
