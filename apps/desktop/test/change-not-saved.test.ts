/**
 * A change the project file does not take (`core/db/save.changeNotSaved`, `packages/core/src/db/save-failure.ts`), as
 * the main process reports it to the UI: as values (step, file, reason), so the UI can show its band „Nicht
 * gespeichert“ with „Erneut versuchen“. An error of the change itself keeps its own code.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore } from "@feldspur/core";
import { restoreFromWire } from "@feldspur/core/errors";
import { afterAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { IPC, type IpcReply } from "../src/shared/api.ts";
import { fakeWebContents } from "./fake-webcontents.ts";

const folder = mkdtempSync(join(tmpdir(), "feldspur-not-saved-"));
const electron = vi.hoisted(() => ({ handlers: new Map<string, (...args: unknown[]) => unknown>() }));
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
  dialog: {},
  clipboard: {},
  ClipboardItem: class {},
  shell: {},
  powerSaveBlocker: { start: () => 0, stop: () => {}, isStarted: () => false },
}));
const { registerIpc } = await import("../src/main/ipc/index.ts");
const { closeStore, openStore, requireStore } = await import("../src/main/state.ts");
registerIpc();

/** Like the bridge: take the answer out of the envelope, throw an error in it as `FeldspurError`. */
const call = async (channel: string, ...args: unknown[]): Promise<unknown> => {
  const reply = (await electron.handlers.get(channel)!({ sender: fakeWebContents() }, ...args)) as IpcReply<unknown>;
  if (reply.ok) return reply.value;
  throw restoreFromWire(reply.error);
};

describe("a project file from an older version that may only be read", () => {
  it("says so on opening, and the open project stays open", () => {
    // Given: an open project, and another file SQLite refuses to update
    const openPath = requireStore().path;
    const otherPath = join(folder, "Schreibgeschuetzt.feldspur");
    ProjectStore.create(otherPath, { projectName: "Alt" }).close();
    const refusal = Object.assign(new Error("attempt to write a readonly database"), { code: "SQLITE_READONLY" });
    const openMock = vi.spyOn(ProjectStore, "open").mockImplementationOnce(() => {
      throw refusal;
    });
    // When, Then
    expect(() => openStore(otherPath, { create: false })).toThrow(
      expect.objectContaining({
        code: "main/state.cannotOpen",
        errorParams: { file: "Schreibgeschuetzt.feldspur", problem: "readOnly" },
      }),
    );
    expect(requireStore().path).toBe(openPath);
    openMock.mockRestore();
  });
});

let projectCount = 0;
let projectPath = "";
let sessionId = "";
let deviceId = "";
beforeEach(() => {
  closeStore();
  projectPath = join(folder, `Projekt-${++projectCount}.feldspur`);
  openStore(projectPath, { create: true });
  const store = requireStore();
  sessionId = store.addSession({ title: "Testmarkt", date: "2026-09-14", place: "", extra: {} }).id;
  deviceId = store.addDevice({ sessionId, label: "Rekorder", isReference: true }).id;
});

afterAll(() => {
  closeStore();
  rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

describe("a change the project file does not take", () => {
  it("reaches the UI as not saved, with the step, the file and the reason", async () => {
    // Given: the project file may only be read
    requireStore().db.run("PRAGMA query_only = 1");
    const errorLines = vi.spyOn(console, "error").mockImplementation(() => {});

    // When: the device is renamed
    const renamed = call(IPC.renameDevice, deviceId, "Handy");

    // Then: the UI hears that the step was not saved, as values
    await expect(renamed).rejects.toEqual(
      expect.objectContaining({
        code: "core/db/save.changeNotSaved",
        kind: "outside",
        errorParams: { stepLabel: "Gerät umbenannt", path: projectPath, failure: "readOnly" },
      }),
    );
    // And: the development log names it like any error from outside
    expect(errorLines).toHaveBeenCalledWith(expect.stringContaining("core/db/save.changeNotSaved"));
    errorLines.mockRestore();
  });

  it("keeps the code of an error of the change itself", async () => {
    await expect(call(IPC.updateSession, sessionId, { title: " " })).rejects.toEqual(
      expect.objectContaining({ code: "main/session.titleEmpty" }),
    );
  });
});
