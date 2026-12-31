/**
 * What an export that filled up the drive says is missing (`apps/desktop/src/main/export/scopes/session-export.ts`), although the
 * check beforehand had found enough. The export itself and the free space are made up; the recording is real and needs
 * ffmpeg, otherwise skipped.
 */
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectExportDefaults, ProjectStore } from "@feldspur/core";
import { applyImport, scanPaths, type ExportFileProgress } from "@feldspur/media";
import { afterAll, beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { hasFFmpeg, makeSyncVideo } from "../../../../../packages/media/test/fixtures.ts";
import { createExportFolder } from "./export-folder.ts";
import { openExportWindow } from "../../mock-webcontents.ts";
import { mockPowerSaveBlocker } from "../../power-blocker.ts";

const userData = mkdtempSync(join(tmpdir(), "feldspur-userdata-"));
const disk = vi.hoisted(() => ({ freeBytes: 0, exportFiles: [] as unknown[] }));
vi.mock("electron", () => ({
  app: { getPath: () => userData },
  ipcMain: { on: () => {}, handle: () => {} },
  powerSaveBlocker: mockPowerSaveBlocker(),
}));
vi.mock("node:fs/promises", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:fs/promises")>()),
  statfs: async () => ({ blocks: 1e9, bavail: disk.freeBytes, bsize: 1 }),
}));
vi.mock("@feldspur/media", async (importOriginal) => {
  const media = await importOriginal<typeof import("@feldspur/media")>();
  const exportSession: typeof media.exportSession = async (_store, _sessionId, outFolder, options) => {
    options?.onFiles?.(disk.exportFiles as ExportFileProgress[]);
    throw media.toFriendlyWriteError(Object.assign(new Error("ENOSPC"), { code: "ENOSPC" }), outFolder);
  };
  return { ...media, exportSession };
});
const { runSessionExport } = await import("../../../src/main/export/scopes/session-export.ts");
const { setWindow } = await import("../../../src/main/window/main-window.ts");

describe.skipIf(!hasFFmpeg())("an export that filled up the drive", () => {
  let folder: string;
  let store: ProjectStore;
  let sessionId: string;
  beforeAll(async () => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-disk-full-"));
    const raw = join(folder, "roh");
    mkdirSync(raw);
    makeSyncVideo(join(raw, "C0001.MP4"), { seconds: 2, creationTime: "2026-09-14T08:18:47.000000Z" });
    store = ProjectStore.open(":memory:");
    sessionId = store.addSession({ title: "Wochenmarkt", date: "2026-09-14", extra: {} }).id;
    applyImport(store, sessionId, await scanPaths([raw]));
  });
  afterAll(() => {
    store.close();
    for (const path of [folder, userData])
      rmSync(path, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  /** The outcome with this much free space left afterwards, and the montage video in this state when it stopped. */
  const getOutcome = (freeBytes: number, videoState: ExportFileProgress["state"]) => {
    disk.freeBytes = freeBytes;
    disk.exportFiles = [{ exportFileKind: "montageVideo", name: "a.mp4", state: videoState, sizeBytes: null }];
    return runSessionExport({
      store,
      webContents: openExportWindow(setWindow).webContents,
      sessionId,
      targetExportFolder: createExportFolder(folder, "ausgabe"),
      sessionExportOptions: { exportSettings: ProjectExportDefaults.parse({ video: true }) },
    });
  };

  it("says how much the montage video still needs, less by what was freed", async () => {
    const failed = { outcomeKind: "failed", error: { code: "media/write-check.diskFull" } };
    // When: no space at all, then 1000 bytes
    const onFullDisk = await getOutcome(0, "active");
    const afterFreeing = await getOutcome(1000, "active");
    // Then
    expect(onFullDisk).toMatchObject({ ...failed, missingBytes: expect.any(Number) });
    expect(afterFreeing).toMatchObject({ ...failed, missingBytes: getMissingBytes(onFullDisk) - 1000 });
    expect(getMissingBytes(onFullDisk)).toBeGreaterThan(1000);
  });

  it.each<{ situation: string; freeBytes: number; videoState: ExportFileProgress["state"] }>([
    { situation: "the video is finished", freeBytes: 0, videoState: "done" },
    { situation: "enough space is free again", freeBytes: 1e12, videoState: "active" },
  ])("names no number if $situation", async ({ freeBytes, videoState }) => {
    expect(await getOutcome(freeBytes, videoState)).toMatchObject({ outcomeKind: "failed", missingBytes: null });
  });
});

/** What the outcome says is missing; it must be a failure that says it. */
function getMissingBytes(outcome: Awaited<ReturnType<typeof runSessionExport>>): number {
  if (outcome.outcomeKind !== "failed" || outcome.missingBytes === null) throw new Error("nothing said to be missing");
  return outcome.missingBytes;
}
