/**
 * The IPC calls for exporting (`apps/desktop/src/main/ipc/export.ts`): which folder an export goes into, when a dialog
 * asks for it and what is remembered, and that nothing is asked while an export runs. The export itself is made up.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectExportDefaults, type ProjectStore } from "@feldspur/core";
import { afterAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { IPC, type IpcReply } from "../src/shared/api.ts";
import type { SessionExportJob } from "../src/main/export.ts";

const electron = vi.hoisted(() => ({
  handlers: new Map<string, (...args: unknown[]) => unknown>(),
  /** What the person chooses in the next folder dialog; null: “Abbrechen”. */
  chosenDir: null as string | null,
  showOpenDialog: vi.fn<(...args: unknown[]) => unknown>(),
}));
const work = vi.hoisted(() => ({ runSessionExport: vi.fn(), runProjectExport: vi.fn() }));
const exportRunMocks = vi.hoisted(() => ({ requireNoExportRun: vi.fn() }));
const userData = mkdtempSync(join(tmpdir(), "feldspur-ipc-export-"));
vi.mock("electron", () => ({
  app: {
    getPath: () => userData,
    getVersion: () => "0.6.0",
    isPackaged: false,
    getAppPath: () => userData,
    addRecentDocument: () => {},
  },
  ipcMain: {
    on: () => {},
    handle: (channel: string, handler: (...args: unknown[]) => unknown) => electron.handlers.set(channel, handler),
  },
  dialog: { showOpenDialog: electron.showOpenDialog },
  shell: {},
  powerSaveBlocker: {},
}));
vi.mock("../src/main/native-texts.ts", () => ({ getNativeText: (key: string) => key }));
vi.mock("../src/main/export.ts", () => ({ runSessionExport: work.runSessionExport }));
vi.mock("../src/main/project-export.ts", () => ({
  runProjectExport: work.runProjectExport,
  findProjectReadmePath: () => null,
}));
vi.mock("../src/main/export-run.ts", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  requireNoExportRun: exportRunMocks.requireNoExportRun,
}));
// Kept in the project's own words, so that only this file's rules are tested, not how the defaults are stored.
vi.mock("../src/main/project-export-defaults.ts", () => {
  const getProjectExportDefaults = (store: ProjectStore) =>
    ProjectExportDefaults.parse(JSON.parse(store.getMeta("test_defaults") ?? "{}"));
  return {
    getProjectExportDefaults,
    setProjectExportDefaults: (store: ProjectStore, patch: Partial<ProjectExportDefaults>) => {
      store.setMeta("test_defaults", JSON.stringify({ ...getProjectExportDefaults(store), ...patch }));
      return getProjectExportDefaults(store);
    },
  };
});
const { registerExportIpc } = await import("../src/main/ipc/export.ts");
const { closeStore, openStore, requireStore, setWindow } = await import("../src/main/state.ts");
registerExportIpc();

// Set by the build (`vite.config.ts`); part of the software line every export gets.
vi.stubGlobal("__FELDSPUR_RELEASED__", "2026-01-01");

const DEFAULT_DIR = join(userData, "Ausgabe");
const OTHER_DIR = join(userData, "USB");

/** Calls a handler as the UI would; an error is thrown. */
async function invoke<T>(channel: string, ...args: unknown[]): Promise<T> {
  const reply = (await electron.handlers.get(channel)!({ sender: null }, ...args)) as IpcReply<T>;
  if (reply.ok) return reply.value;
  throw new Error(reply.error.code);
}
const getLastJob = () => work.runSessionExport.mock.lastCall![0] as SessionExportJob;
const getExportDir = async () => (await invoke<ProjectExportDefaults>(IPC.getProjectExportDefaults)).exportDir;

describe("exporting over IPC", () => {
  let projectCount = 0;
  beforeEach(() => {
    vi.clearAllMocks();
    exportRunMocks.requireNoExportRun.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
    electron.showOpenDialog.mockImplementation(async () => ({
      canceled: electron.chosenDir === null,
      filePaths: electron.chosenDir === null ? [] : [electron.chosenDir],
    }));
    work.runSessionExport.mockResolvedValue({ kind: "cancelled", exportFiles: [] });
    work.runProjectExport.mockImplementation(async (_store, _page, dir: string) => ({ dir, sessions: [] }));
    setWindow({ isDestroyed: () => true, setTitle: () => {} } as never);
    openStore(join(userData, `Projekt-${++projectCount}.feldspur`), { create: true });
    return () => closeStore();
  });
  afterAll(() => rmSync(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

  it("asks for the export folder at the first export and remembers it as an undo step", async () => {
    // Given
    electron.chosenDir = DEFAULT_DIR;
    // When
    await invoke(IPC.exportSession, "s1", {});
    // Then
    expect(getLastJob()).toMatchObject({ sessionId: "s1", targetExportDir: DEFAULT_DIR });
    expect(await getExportDir()).toBe(DEFAULT_DIR);
    expect(requireStore().history.undo()).toBe("Vorgaben für die Ausgabe geändert");
    expect(await getExportDir()).toBeNull();
  });

  it("does not ask again once there is an export folder", async () => {
    // Given
    electron.chosenDir = DEFAULT_DIR;
    await invoke(IPC.chooseExportDir);
    electron.showOpenDialog.mockClear();
    // When
    await invoke(IPC.exportSession, "s1", { overrides: { videoHeight: 540 }, rewriteAll: true });
    await invoke(IPC.exportProject, { sessionIds: ["s1"] });
    // Then: what deviates this time does not change the defaults
    expect(electron.showOpenDialog).not.toHaveBeenCalled();
    expect(getLastJob().options).toMatchObject({ settings: { videoHeight: 540 }, rewriteAll: true });
    expect(work.runProjectExport.mock.lastCall![2]).toBe(DEFAULT_DIR);
    expect(await invoke(IPC.getProjectExportDefaults)).toMatchObject({ videoHeight: 720 });
  });

  it("exports into another folder this one time without remembering it", async () => {
    // Given
    electron.chosenDir = DEFAULT_DIR;
    await invoke(IPC.chooseExportDir);
    // When: chosen in the dialog, then named by the request itself
    electron.chosenDir = OTHER_DIR;
    await invoke(IPC.exportSession, "s1", { askForOtherDir: true });
    expect(getLastJob().targetExportDir).toBe(OTHER_DIR);
    electron.showOpenDialog.mockClear();
    await invoke(IPC.exportSession, "s1", { targetExportDir: OTHER_DIR, acceptOriginals: true });
    // Then
    expect(electron.showOpenDialog).not.toHaveBeenCalled();
    expect(getLastJob()).toMatchObject({ targetExportDir: OTHER_DIR, options: { acceptOriginals: true } });
    expect(await getExportDir()).toBe(DEFAULT_DIR);
  });

  it("does nothing when the dialog is cancelled", async () => {
    electron.chosenDir = null;
    expect(await invoke(IPC.exportSession, "s1", {})).toBeNull();
    expect(await invoke(IPC.exportProject, { sessionIds: ["s1"] })).toBeNull();
    expect(await invoke(IPC.chooseExportDir)).toBeNull();
    expect(work.runSessionExport).not.toHaveBeenCalled();
    expect(work.runProjectExport).not.toHaveBeenCalled();
    expect(await getExportDir()).toBeNull();
  });

  it("asks for no folder while an export runs", async () => {
    // Given
    exportRunMocks.requireNoExportRun.mockImplementation(() => {
      throw new Error("running");
    });
    // When, Then
    await expect(invoke(IPC.exportSession, "s1", {})).rejects.toThrow();
    await expect(invoke(IPC.exportProject, { sessionIds: ["s1"] })).rejects.toThrow();
    expect(electron.showOpenDialog).not.toHaveBeenCalled();
  });

  it("does not write into a project that was closed while the dialog was open", async () => {
    // Given: another project is opened before the person has chosen
    electron.showOpenDialog.mockImplementation(async () => {
      openStore(join(userData, `Projekt-${++projectCount}.feldspur`), { create: true });
      return { canceled: false, filePaths: [DEFAULT_DIR] };
    });
    // When, Then
    await expect(invoke(IPC.exportSession, "s1", {})).rejects.toThrow("projectSwitched");
    expect(work.runSessionExport).not.toHaveBeenCalled();
    expect(await getExportDir()).toBeNull();
  });
});
