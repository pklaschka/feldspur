import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { fromWire } from "@feldspur/core/errors";
import { IPC, type IpcReply } from "../src/shared/api.ts";
import { fakeWebContents } from "./fake-webcontents.ts";

/**
 * Issue #244: if the project is switched while a file dialog is open (double-click on another file, “Öffnen mit” / open
 * with), the call afterwards does not continue with the closed project but says what happened. The same applies to
 * calls that compute for a long time and then save.
 */
const dir = mkdtempSync(join(tmpdir(), "feldspur-wechsel-"));
const e = vi.hoisted(() => ({
  handlers: new Map<string, (...args: unknown[]) => unknown>(),
  dialog: null as null | ((r: { canceled: boolean; filePath?: string; filePaths: string[] }) => void),
}));
const waitForDialog = () =>
  new Promise<{ canceled: boolean; filePath?: string; filePaths: string[] }>((res) => (e.dialog = res));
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
    handle: (channel: string, fn: (...args: unknown[]) => unknown) => e.handlers.set(channel, fn),
  },
  dialog: { showSaveDialog: waitForDialog, showOpenDialog: waitForDialog },
  clipboard: {},
  ClipboardItem: class {},
  shell: {},
  powerSaveBlocker: { start: () => 0, stop: () => {}, isStarted: () => false },
}));
const { registerIpc } = await import("../src/main/ipc/index.ts");
const { closeStore, openStore, requireStore } = await import("../src/main/state.ts");
registerIpc();
// Otherwise set by the build (vite.config.ts); the export names the release date in the LIESMICH.
vi.stubGlobal("__FELDSPUR_RELEASED__", "2026-01-01");

/** Like the bridge: take the answer out of the envelope, throw an error in it as `FeldspurError`. */
const call = async (channel: string, ...args: unknown[]) => {
  const reply = (await e.handlers.get(channel)!({ sender: fakeWebContents() }, ...args)) as IpcReply<unknown>;
  if (reply.ok) return reply.value;
  throw fromWire(reply.error);
};

/** Close the open dialog with this choice as soon as it has opened. */
async function answerDialog(path: string): Promise<void> {
  await vi.waitFor(() => expect(e.dialog).not.toBeNull());
  e.dialog!({ canceled: false, filePath: path, filePaths: [path] });
  e.dialog = null;
}

let n = 0;
beforeEach(() => {
  e.dialog = null;
  openStore(join(dir, `Erstes-${++n}.feldspur`), true);
});
afterAll(() => {
  closeStore();
  rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

const SWITCHED = "main/state.projectSwitched";

describe("project switch during a file dialog", () => {
  it.each`
    aufruf                            | channel                | args                        | gewählt
    ${"Sicherung erstellen"}          | ${IPC.createBackup}    | ${[]}                       | ${"Sicherung.feldspur"}
    ${"Änderungsprotokoll speichern"} | ${IPC.exportChangeLog} | ${[]}                       | ${"Protokoll.csv"}
    ${"Ausgeben"}                     | ${IPC.exportSession}   | ${["s1", { video: false }]} | ${"Ausgabe"}
  `("$aufruf ends with an understandable message and writes nothing", async ({ channel, args, gewählt }) => {
    const chosen = join(dir, `${n}-${gewählt}`);
    // Given: the dialog is open
    const pending = call(channel, ...args);
    await vi.waitFor(() => expect(e.dialog).not.toBeNull());
    // When: meanwhile another project is opened and then something is chosen in the dialog
    openStore(join(dir, `Zweites-${n}.feldspur`), true);
    await answerDialog(chosen);
    // Then: the call does not continue in the old, closed project
    await expect(pending).rejects.toThrow(SWITCHED);
    expect(existsSync(chosen)).toBe(false);
  });

  it("without a switch the backup is created at the chosen location", async () => {
    const chosen = join(dir, "backup-without-switch.feldspur");
    // When: a location is chosen in the dialog and the project stays open
    const pending = call(IPC.createBackup);
    await answerDialog(chosen);
    // Then: the backup lies there
    expect(await pending).toBe(chosen);
    expect(existsSync(chosen)).toBe(true);
  });
});

describe("project switch while a call is computing", () => {
  it("measuring loudness names the switch instead of an error from the closed project", async () => {
    // Given: an audio recording whose level is being measured (the file is made up, measuring fails)
    const s = requireStore();
    const source = s.addSource({
      sessionId: s.addSession({ title: "Testmarkt", date: "2026-09-14", place: "", extra: {} }).id,
      deviceId: null,
      kind: "audio",
      fileName: "ZOOM0001.WAV",
      originalPath: join(dir, "does-not-exist", "ZOOM0001.WAV"),
      sizeBytes: 3,
      sha256: "0".repeat(64),
      durationMs: 1000,
      metadata: {},
    });
    const pending = call(IPC.measureLevel, source.id);
    // When: meanwhile another project is opened
    openStore(join(dir, `Zweites-${n}.feldspur`), true);
    // Then: the switch counts, not what goes wrong in the old project afterwards
    await expect(pending).rejects.toThrow(SWITCHED);
  });
});
