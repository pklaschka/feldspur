/**
 * Showing files and folders in the system's file manager (`apps/desktop/src/main/file-manager`) over IPC, as the UI
 * does: only what belongs to the open project or a path the main process has sent, and an error if nothing exists
 * there.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { ProjectStore } from "@feldspur/core";
import { restoreFromWire } from "@feldspur/core/errors";
import { afterAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  type BackupOverview,
  IPC,
  type IpcReply,
  type ProjectOriginals,
  type RecentProject,
} from "../../src/shared/api/index.ts";

const folder = mkdtempSync(join(tmpdir(), "feldspur-show-in-folder-"));
const electron = vi.hoisted(() => ({
  handlers: new Map<string, (...args: unknown[]) => unknown>(),
  showItemInFolder: vi.fn(),
}));
let projectCount = 0;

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
    handle: (channel: string, handler: (...args: unknown[]) => unknown) => electron.handlers.set(channel, handler),
  },
  dialog: {},
  clipboard: {},
  ClipboardItem: class {},
  shell: { showItemInFolder: electron.showItemInFolder },
  powerSaveBlocker: { start: () => 0, stop: () => {}, isStarted: () => false },
}));
const { registerIpc } = await import("../../src/main/ipc/index.ts");
const { closeStore, openStore } = await import("../../src/main/project-lifecycle/project-lifecycle.ts");
const { requireStore } = await import("../../src/main/open-project.ts");
registerIpc();

beforeEach(() => {
  electron.showItemInFolder.mockClear();
  // Silences the development log (`handle.ts`), which prints every rejected call.
  vi.spyOn(console, "error").mockImplementation(() => {});
  openStore(join(folder, `Zoo-${++projectCount}.feldspur`), { create: true });
});
afterAll(() => {
  closeStore();
  rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

describe("the original of a file of the session", () => {
  it("is shown where the project says it is", async () => {
    const video = addVideo(requireStore(), createOriginal("C0001.MP4"));
    await call(IPC.showSourceInFolder, video.id);
    expect(electron.showItemInFolder).toHaveBeenCalledExactlyOnceWith(video.originalPath);
  });

  it("that is gone is an error with its label and the place where it was", async () => {
    const originalPath = join(folder, "abgezogen", "C0002.MP4");
    const video = addVideo(requireStore(), originalPath);
    await expect(call(IPC.showSourceInFolder, video.id)).rejects.toMatchObject({
      code: "main/file-manager.originalNotFound",
      kind: "missing",
      params: { label: video.label, path: originalPath },
    });
    expect(electron.showItemInFolder).not.toHaveBeenCalled();
  });

  it("is not shown for a file of another project, nor for a path in place of an id", async () => {
    // Given: a file of a project that is no longer open
    const video = addVideo(requireStore(), createOriginal("C0003.MP4"));
    openStore(join(folder, `Anderes-${projectCount}.feldspur`), { create: true });
    // When, Then
    await expect(call(IPC.showSourceInFolder, video.id)).rejects.toThrow("core/db.notFound");
    await expect(call(IPC.showSourceInFolder, video.originalPath)).rejects.toThrow("core/db.notFound");
    await expect(call(IPC.showSourceInFolder, { id: video.id })).rejects.toThrow("core/db.notFound");
    expect(electron.showItemInFolder).not.toHaveBeenCalled();
  });
});

describe("the file of the open project", () => {
  it("is shown", async () => {
    await call(IPC.showProjectInFolder);
    expect(electron.showItemInFolder).toHaveBeenCalledExactlyOnceWith(requireStore().path);
  });

  it("is an error while no project is open", async () => {
    closeStore();
    await expect(call(IPC.showProjectInFolder)).rejects.toThrow("main/open-project.noProject");
  });
});

describe("a path", () => {
  it("is shown once the main process has named it: a recent project, a backup, a folder of originals", async () => {
    // Given: a project with a backup and an original
    const projectPath = requireStore().path;
    const originalPath = createOriginal("C0004.MP4");
    addVideo(requireStore(), originalPath);
    const backupPath = (await call(IPC.createBackup)) as string;
    // When, Then: no path is shown before the UI has received the list that contains it
    await expect(call(IPC.showInFolder, backupPath)).rejects.toThrow("unexpected");
    await expect(call(IPC.showInFolder, dirname(originalPath))).rejects.toThrow("unexpected");
    expect(electron.showItemInFolder).not.toHaveBeenCalled();
    // When: the UI requests the lists
    const recentProjects = (await call(IPC.getRecentProjects)) as RecentProject[];
    const backupOverview = (await call(IPC.getBackups)) as BackupOverview;
    const projectOriginals = (await call(IPC.getProjectOriginals)) as ProjectOriginals;
    expect(recentProjects[0]?.path).toBe(projectPath);
    expect(backupOverview.backups.map((backup) => backup.path)).toContain(backupPath);
    expect(projectOriginals.folders.map((originalsFolder) => originalsFolder.path)).toEqual([dirname(originalPath)]);
    // Then
    for (const path of [projectPath, backupPath, dirname(originalPath)]) await call(IPC.showInFolder, path);
    expect(electron.showItemInFolder.mock.calls).toEqual([[projectPath], [backupPath], [dirname(originalPath)]]);
  });

  it("of the UI's own is refused, also next to a path that was named", async () => {
    await call(IPC.getRecentProjects);
    const pathBesideProject = createOriginal("geheim.txt", dirname(requireStore().path));
    await expect(call(IPC.showInFolder, pathBesideProject)).rejects.toThrow("unexpected");
    await expect(call(IPC.showInFolder, dirname(requireStore().path))).rejects.toThrow("unexpected");
    expect(electron.showItemInFolder).not.toHaveBeenCalled();
  });

  it("where nothing is any more is an error that names it", async () => {
    // Given: a backup that was deleted after the UI received the list
    const backupPath = (await call(IPC.createBackup)) as string;
    await call(IPC.getBackups);
    rmSync(backupPath);
    // When, Then
    await expect(call(IPC.showInFolder, backupPath)).rejects.toMatchObject({
      code: "main/file-manager.pathNotFound",
      params: { path: backupPath },
    });
    expect(electron.showItemInFolder).not.toHaveBeenCalled();
  });
});

/** Calls the main process like the UI does. A rejected call throws the error the UI would get. */
async function call(channel: string, ...args: unknown[]): Promise<unknown> {
  const reply = (await electron.handlers.get(channel)!({}, ...args)) as IpcReply<unknown>;
  if (!reply.ok) throw restoreFromWire(reply.error);
  return reply.value;
}

/** Creates the file of an original, by default in a folder that only this project uses. */
function createOriginal(fileName: string, originalsFolder = join(folder, `Originale-${projectCount}`)): string {
  mkdirSync(originalsFolder, { recursive: true });
  const originalPath = join(originalsFolder, fileName);
  writeFileSync(originalPath, "Testinhalt");
  return originalPath;
}

/** Adds a video to a new session of the project. */
function addVideo(store: ProjectStore, originalPath: string) {
  const sessionId = store.addSession({ title: "Wochenmarkt", date: "2026-09-14", place: "", extra: {} }).id;
  const device = store.addDevice({ sessionId, label: "Kamera" });
  return store.addSource({
    sessionId,
    deviceId: device.id,
    originalPath,
    sizeBytes: 1,
    metadata: {},
    sourceKind: "video",
    fileName: "C0001.MP4",
    sha256: "1".padStart(64, "0"),
    durationMs: 60_000,
  });
}
