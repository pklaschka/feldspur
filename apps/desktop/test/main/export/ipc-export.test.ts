/**
 * The IPC calls for exporting (`apps/desktop/src/main/ipc/export.ts`): which folder an export goes into, when a dialog
 * asks for it and what is remembered, and that nothing is asked while an export runs. The export itself is made up.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectExportDefaults, type ProjectStore } from "@feldspur/core";
import { afterAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { IPC, type IpcReply, type SessionExportOutcome } from "../../../src/shared/api/index.ts";
import type { SessionExportJob } from "../../../src/main/export/scopes/session-export.ts";

const electron = vi.hoisted(() => ({
  handlers: new Map<string, (...args: unknown[]) => unknown>(),
  /** What the person chooses in the next folder dialog; null: “Abbrechen”. */
  chosenFolder: null as string | null,
  showOpenDialog: vi.fn<(...args: unknown[]) => unknown>(),
  showItemInFolder: vi.fn(),
  openPath: vi.fn(async () => ""),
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
  shell: { showItemInFolder: electron.showItemInFolder, openPath: electron.openPath },
  powerSaveBlocker: {},
}));
vi.mock("../../../src/main/window/native-texts.ts", () => ({ getNativeText: (key: string) => key }));
vi.mock("../../../src/main/export/scopes/session-export.ts", () => ({ runSessionExport: work.runSessionExport }));
vi.mock("../../../src/main/export/scopes/project-export.ts", () => ({
  runProjectExport: work.runProjectExport,
  findProjectReadmePath: () => null,
}));
vi.mock("../../../src/main/export/export-run.ts", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  requireNoExportRun: exportRunMocks.requireNoExportRun,
}));
// Kept in the project's own words, so that only this file's rules are tested, not how the defaults are stored.
vi.mock("../../../src/main/export/project-export-defaults.ts", () => {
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
const { registerExportIpc } = await import("../../../src/main/ipc/export.ts");
const { getSessionExportOutcome, setSessionExportOutcome } = await import("../../../src/main/export/export-run.ts");
const { closeStore, openStore } = await import("../../../src/main/project-lifecycle/project-lifecycle.ts");
const { requireStore } = await import("../../../src/main/open-project.ts");
const { setWindow } = await import("../../../src/main/window/main-window.ts");
const { getOneTimeExportFolder } = await import("../../../src/main/export/one-time-export-folder.ts");
registerExportIpc();

// Set by the build (`vite.config.ts`); part of the software line every export gets.
vi.stubGlobal("__FELDSPUR_RELEASED__", "2026-01-01");

const DEFAULT_FOLDER = join(userData, "Ausgabe");
const OTHER_FOLDER = join(userData, "USB");

describe("exporting over IPC", () => {
  let projectCount = 0;
  beforeEach(() => {
    vi.clearAllMocks();
    exportRunMocks.requireNoExportRun.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
    electron.showOpenDialog.mockImplementation(async () => ({
      canceled: electron.chosenFolder === null,
      filePaths: electron.chosenFolder === null ? [] : [electron.chosenFolder],
    }));
    work.runSessionExport.mockResolvedValue({ outcomeKind: "cancelled", exportFiles: [] });
    work.runProjectExport.mockImplementation(async (_store, _page, folder: string) => ({ folder, sessions: [] }));
    setWindow({ isDestroyed: () => true, setTitle: () => {} } as never);
    openStore(join(userData, `Projekt-${++projectCount}.feldspur`), { create: true });
    return () => closeStore();
  });
  afterAll(() => rmSync(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

  it("asks for the export folder at the first export and remembers it as an undo step", async () => {
    // Given
    electron.chosenFolder = DEFAULT_FOLDER;
    // When
    await invoke(IPC.exportSession, "s1", {});
    // Then
    expect(getLastJob()).toMatchObject({ sessionId: "s1", targetExportFolder: DEFAULT_FOLDER });
    expect(await getExportFolder()).toBe(DEFAULT_FOLDER);
    expect(requireStore().history.undo()).toBe("Vorgaben für die Ausgabe geändert");
    expect(await getExportFolder()).toBeNull();
  });

  it("does not ask again once there is an export folder", async () => {
    // Given
    electron.chosenFolder = DEFAULT_FOLDER;
    await invoke(IPC.chooseExportFolder);
    electron.showOpenDialog.mockClear();
    // When
    await invoke(IPC.exportSession, "s1", { overrides: { videoHeight: 540 }, rewriteAll: true });
    await invoke(IPC.exportProject, { sessionIds: ["s1"] });
    // Then: what deviates this time does not change the defaults
    expect(electron.showOpenDialog).not.toHaveBeenCalled();
    expect(getLastJob().sessionExportOptions).toMatchObject({ exportSettings: { videoHeight: 540 }, rewriteAll: true });
    expect(work.runProjectExport.mock.lastCall![2]).toBe(DEFAULT_FOLDER);
    expect(await invoke(IPC.getProjectExportDefaults)).toMatchObject({ videoHeight: 720 });
  });

  it("asks for another export folder although one is chosen, and answers with all defaults", async () => {
    // Given: a first export asked for the folder
    electron.chosenFolder = DEFAULT_FOLDER;
    await invoke(IPC.exportSession, "s1", {});
    expect(electron.showOpenDialog.mock.lastCall![1]).toMatchObject({ buttonLabel: "exportHere" });
    // When
    electron.chosenFolder = OTHER_FOLDER;
    const projectExportDefaults = await invoke(IPC.chooseExportFolder);
    // Then: nothing is exported by it, and its button says so
    expect(electron.showOpenDialog).toHaveBeenCalledTimes(2);
    expect(electron.showOpenDialog.mock.lastCall![1]).toMatchObject({ buttonLabel: "useThisFolder" });
    expect(projectExportDefaults).toEqual(ProjectExportDefaults.parse({ exportFolder: OTHER_FOLDER }));
    expect(work.runSessionExport).toHaveBeenCalledOnce();
  });

  it("chooses another folder for one export without starting it or changing the export folder", async () => {
    // Given
    electron.chosenFolder = DEFAULT_FOLDER;
    await invoke(IPC.chooseExportFolder);
    // When
    electron.chosenFolder = OTHER_FOLDER;
    expect(await invoke(IPC.chooseOneTimeExportFolder, "s1")).toBe("chosen");
    // Then
    expect(work.runSessionExport).not.toHaveBeenCalled();
    expect(getOneTimeExportFolder(requireStore(), "s1")).toBe(OTHER_FOLDER);
    expect(getOneTimeExportFolder(requireStore(), "s2")).toBeNull();
    expect(await getExportFolder()).toBe(DEFAULT_FOLDER);
    // When: “Ausgeben” names the folder the room shows
    electron.showOpenDialog.mockClear();
    await invoke(IPC.exportSession, "s1", { targetExportFolder: OTHER_FOLDER, acceptOriginals: true });
    // Then
    expect(electron.showOpenDialog).not.toHaveBeenCalled();
    expect(getLastJob()).toMatchObject({
      targetExportFolder: OTHER_FOLDER,
      sessionExportOptions: { acceptOriginals: true },
    });
    expect(await getExportFolder()).toBe(DEFAULT_FOLDER);
  });

  it("exports only into a folder the person chose: export folder, folder for one time, folder of a stopped export", async () => {
    // Given: an export folder, and a folder for one time of another session
    electron.chosenFolder = DEFAULT_FOLDER;
    await invoke(IPC.chooseExportFolder);
    electron.chosenFolder = OTHER_FOLDER;
    await invoke(IPC.chooseOneTimeExportFolder, "s2");
    // When, Then: a path of the UI's own, or the folder of another session, starts nothing
    await expect(invoke(IPC.exportSession, "s1", { targetExportFolder: tmpdir() })).rejects.toThrow("unexpected");
    await expect(invoke(IPC.exportSession, "s1", { targetExportFolder: OTHER_FOLDER })).rejects.toThrow("unexpected");
    expect(work.runSessionExport).not.toHaveBeenCalled();
    expect(electron.showOpenDialog).toHaveBeenCalledTimes(2);
    // When, Then: the export folder named outright, and the folder an export stopped in, are taken
    await invoke(IPC.exportSession, "s1", { targetExportFolder: DEFAULT_FOLDER });
    expect(getLastJob()).toMatchObject({ sessionId: "s1", targetExportFolder: DEFAULT_FOLDER });
    const archiveFolder = join(userData, "Archiv");
    setSessionExportOutcome("s1", {
      outcomeKind: "failed",
      targetExportFolder: archiveFolder,
    } as SessionExportOutcome);
    await invoke(IPC.exportSession, "s1", { targetExportFolder: archiveFolder });
    expect(getLastJob()).toMatchObject({ sessionId: "s1", targetExportFolder: archiveFolder });
    // When, Then: a finished export elsewhere is no reason to write there again
    setSessionExportOutcome("s1", {
      outcomeKind: "written",
      folder: join(archiveFolder, "Einsatz"),
    } as SessionExportOutcome);
    await expect(invoke(IPC.exportSession, "s1", { targetExportFolder: archiveFolder })).rejects.toThrow("unexpected");
  });

  it("forgets how an export stopped when the same folder is chosen again, not when it is another one", async () => {
    // Given: an export into the folder for one time failed
    setSessionExportOutcome("s1", { outcomeKind: "failed", targetExportFolder: OTHER_FOLDER } as SessionExportOutcome);
    // When, Then
    electron.chosenFolder = join(userData, "Archiv");
    await invoke(IPC.chooseOneTimeExportFolder, "s1");
    expect(getSessionExportOutcome("s1")).not.toBeNull();
    electron.chosenFolder = OTHER_FOLDER;
    await invoke(IPC.chooseOneTimeExportFolder, "s1");
    expect(getSessionExportOutcome("s1")).toBeNull();
    expect(getOneTimeExportFolder(requireStore(), "s1")).toBe(OTHER_FOLDER);
  });

  it("goes back to the export folder: asked to, by choosing it, or with the project; not by “Abbrechen”", async () => {
    // Given
    electron.chosenFolder = DEFAULT_FOLDER;
    await invoke(IPC.chooseExportFolder);
    const chooseOtherFolder = async () => {
      electron.chosenFolder = OTHER_FOLDER;
      await invoke(IPC.chooseOneTimeExportFolder, "s1");
      expect(getOneTimeExportFolder(requireStore(), "s1")).toBe(OTHER_FOLDER);
    };
    // When, Then: asked to
    await chooseOtherFolder();
    await invoke(IPC.forgetOneTimeExportFolder, "s1");
    expect(getOneTimeExportFolder(requireStore(), "s1")).toBeNull();
    // When, Then: “Abbrechen” keeps it, choosing the export folder itself gives it up
    await chooseOtherFolder();
    electron.chosenFolder = null;
    expect(await invoke(IPC.chooseOneTimeExportFolder, "s1")).toBe("cancelled");
    expect(getOneTimeExportFolder(requireStore(), "s1")).toBe(OTHER_FOLDER);
    electron.chosenFolder = DEFAULT_FOLDER;
    expect(await invoke(IPC.chooseOneTimeExportFolder, "s1")).toBe("isExportFolder");
    expect(getOneTimeExportFolder(requireStore(), "s1")).toBeNull();
    // When, Then: another project starts without it
    await chooseOtherFolder();
    openStore(join(userData, `Projekt-${++projectCount}.feldspur`), { create: true });
    expect(getOneTimeExportFolder(requireStore(), "s1")).toBeNull();
  });

  it("does nothing when the dialog is cancelled", async () => {
    electron.chosenFolder = null;
    expect(await invoke(IPC.exportSession, "s1", {})).toBeNull();
    expect(await invoke(IPC.exportProject, { sessionIds: ["s1"] })).toBeNull();
    expect(await invoke(IPC.chooseExportFolder)).toBeNull();
    expect(work.runSessionExport).not.toHaveBeenCalled();
    expect(work.runProjectExport).not.toHaveBeenCalled();
    expect(await getExportFolder()).toBeNull();
  });

  it("shows only what the main process knows to be in the way of an export", async () => {
    // Given: a failed export that names a file, and one that names none
    const ownPath = join(userData, "LIESMICH.html");
    writeFileSync(ownPath, "my own");
    const keepFailure = (sessionId: string, pathToFix: string | null) =>
      setSessionExportOutcome(sessionId, { outcomeKind: "failed", pathToFix } as SessionExportOutcome);
    keepFailure("s1", ownPath);
    keepFailure("s2", null);
    // When, Then
    expect(await invoke(IPC.showPathToFix, "s1")).toBe(true);
    expect(electron.showItemInFolder).toHaveBeenCalledExactlyOnceWith(ownPath);
    expect(await invoke(IPC.showPathToFix, "s2")).toBe(false);
    expect(await invoke(IPC.showPathToFix, "/etc/passwd")).toBe(false);
    expect(await invoke(IPC.showPathToFix, null)).toBe(false);
    expect(electron.showItemInFolder).toHaveBeenCalledOnce();
    // When: the person has moved the file away already, then its folder opens
    rmSync(ownPath);
    expect(await invoke(IPC.showPathToFix, "s1")).toBe(true);
    expect(electron.openPath).toHaveBeenCalledExactlyOnceWith(userData);
  });

  it("asks for no folder while an export runs", async () => {
    // Given
    exportRunMocks.requireNoExportRun.mockImplementation(() => {
      throw new Error("running");
    });
    // When, Then
    await expect(invoke(IPC.exportSession, "s1", {})).rejects.toThrow();
    await expect(invoke(IPC.exportProject, { sessionIds: ["s1"] })).rejects.toThrow();
    await expect(invoke(IPC.chooseOneTimeExportFolder, "s1")).rejects.toThrow();
    expect(electron.showOpenDialog).not.toHaveBeenCalled();
  });

  it("does not write into a project that was closed while the dialog was open", async () => {
    // Given: another project is opened before the person has chosen
    electron.showOpenDialog.mockImplementation(async () => {
      openStore(join(userData, `Projekt-${++projectCount}.feldspur`), { create: true });
      return { canceled: false, filePaths: [DEFAULT_FOLDER] };
    });
    // When, Then
    await expect(invoke(IPC.exportSession, "s1", {})).rejects.toThrow("projectSwitched");
    expect(work.runSessionExport).not.toHaveBeenCalled();
    expect(await getExportFolder()).toBeNull();
  });
});

function getLastJob() {
  return work.runSessionExport.mock.lastCall![0] as SessionExportJob;
}
async function getExportFolder() {
  return (await invoke<ProjectExportDefaults>(IPC.getProjectExportDefaults)).exportFolder;
}

/** Calls a handler as the UI would; an error is thrown. */
async function invoke<T>(channel: string, ...args: unknown[]): Promise<T> {
  const reply = (await electron.handlers.get(channel)!({ sender: null }, ...args)) as IpcReply<T>;
  if (reply.ok) return reply.value;
  throw new Error(reply.error.code);
}
