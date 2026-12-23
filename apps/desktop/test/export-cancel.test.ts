/**
 * “Ausgeben” (export) step: cancellation and errors in the middle of an export (`apps/desktop/src/main/export.ts`).
 * Afterwards the recorded state of the last export must never present a half-finished export as current, and the
 * computer may sleep again. Needs ffmpeg, otherwise skipped.
 */
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import type { EventEmitter } from "node:events";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore } from "@feldspur/core";
import { applyImport, scanPaths } from "@feldspur/media";
import { afterAll, beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { hasFFmpeg, makeSyncVideo } from "../../../packages/media/test/fixtures.ts";
import { fakeWebContents } from "./fake-webcontents.ts";
import { fakePowerSaveBlocker } from "./power-blocker.ts";
import { IPC, type ExportProgress } from "../src/shared/api.ts";

const userData = mkdtempSync(join(tmpdir(), "feldspur-userdata-"));
const power = vi.hoisted(() => ({ blocker: null as unknown as ReturnType<typeof fakePowerSaveBlocker> }));
vi.mock("electron", () => ({
  app: { getPath: () => userData },
  ipcMain: { on: () => {}, handle: () => {} },
  powerSaveBlocker: (power.blocker = fakePowerSaveBlocker()),
}));
const { abortExport, cancelExport, isExportRunning, runExport } = await import("../src/main/export.ts");

describe.skipIf(!hasFFmpeg())("export into the same folder: cancellation and errors", () => {
  let dir: string;
  let store: ProjectStore;
  let sessionId: string;

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), "feldspur-cancel-"));
    const raw = join(dir, "roh");
    mkdirSync(raw);
    makeSyncVideo(join(raw, "C0001.MP4"), { seconds: 20, creationTime: "2026-09-14T08:18:47.000000Z" });
    store = ProjectStore.open(":memory:");
    sessionId = store.addSession({ title: "Testmarkt", date: "2026-09-14", extra: {} }).id;
    applyImport(store, sessionId, await scanPaths([raw]));
  });
  afterAll(() => {
    store?.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    rmSync(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  it("reports the cancellation instead of an error and forgets the old export in the same folder", async () => {
    const out = join(dir, "ausgabe");
    // Given: a finished export without video, recorded as the last state in the project file
    const quiet = fakeWebContents();
    const first = await runExport(store, quiet, sessionId, out, { video: false });
    expect("cancelled" in first).toBe(false);
    expect(store.getExportRecord(sessionId)).not.toBeNull();

    // When: exporting with video into the same folder and cancelling during the video
    const wc = fakeWebContents((channel: string, progress: ExportProgress) => {
      if (channel === IPC.exportProgress && progress.step === "montageVideo") cancelExport(sessionId);
    });
    const result = await runExport(store, wc, sessionId, out, { video: true });
    expect(result).toMatchObject({ cancelled: true });
    // Then: the old state no longer holds (half-written files may lie there), and there is no video
    expect(store.getExportRecord(sessionId)).toBeNull();
    expect(readdirSync(join(out, readdirSync(out)[0]!)).some((fileName) => fileName.endsWith(".mp4"))).toBe(false);
    expect(isExportRunning()).toBe(false);
  });

  it("forgets the old export on the first write, so a crash does not leave a half one as current", async () => {
    const out = join(dir, "absturz");
    // Given: a finished export in this folder
    await runExport(store, fakeWebContents(), sessionId, out, { video: false });
    expect(store.getExportRecord(sessionId)).not.toBeNull();

    // When: exporting again with video into the same folder and the app is closed during the video
    let duringVideo: unknown = "not reached";
    const wc = fakeWebContents((channel: string, progress: ExportProgress) => {
      if (channel !== IPC.exportProgress || progress.step !== "montageVideo" || duringVideo !== "not reached") return;
      duringVideo = store.getExportRecord(sessionId);
      abortExport();
    });
    // Then: the old state was already forgotten during the video, and closing cancels the export
    expect(await runExport(store, wc, sessionId, out, { video: true })).toMatchObject({ cancelled: true });
    expect(duringVideo).toBeNull();
    expect(isExportRunning()).toBe(false);
  });

  it("keeps the computer awake during the export and releases it afterwards (issue #142)", async () => {
    const seen: { types: string[]; throttling: boolean }[] = [];
    const wc = fakeWebContents((channel: string) => {
      if (channel === IPC.exportProgress)
        seen.push({ types: [...power.blocker.active.values()], throttling: wc.getBackgroundThrottling() });
    });
    // When: exporting
    await runExport(store, wc, sessionId, join(dir, "wach"), { video: false });
    // Then: the computer stays awake at every step and the window unthrottled; afterwards both are released
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((blocker) => blocker.types.join() === "prevent-app-suspension" && !blocker.throttling)).toBe(
      true,
    );
    expect(power.blocker.active.size).toBe(0);
    expect(wc.getBackgroundThrottling()).toBe(true);
  });

  it("releases the computer also after a cancellation", async () => {
    const wc = fakeWebContents((channel: string, progress: ExportProgress) => {
      if (channel === IPC.exportProgress && progress.step === "montageVideo") cancelExport(sessionId);
    });
    // When: cancelled during the video, the computer is released afterwards
    expect(await runExport(store, wc, sessionId, join(dir, "wach-abbruch"), { video: true })).toMatchObject({
      cancelled: true,
    });
    expect(power.blocker.active.size).toBe(0);
  });

  it("does not hang when the UI reloads during the overlays (issue #137)", async () => {
    const out = join(dir, "reloaded");
    // When: the UI gets the request for overlays, never answers and reloads instead
    const wc = fakeWebContents((channel: string) => {
      if (channel === IPC.overlayRequest)
        queueMicrotask(() => (wc as unknown as EventEmitter).emit("did-start-loading"));
    });
    // Then: the export is cancelled with a message instead of hanging
    await expect(runExport(store, wc, sessionId, out, { video: true })).rejects.toThrow(
      "main/export-renderer-bridge.surfaceGone",
    );
    expect(isExportRunning()).toBe(false);
    // Then: the next export is possible again
    const again = await runExport(store, fakeWebContents(), sessionId, out, { video: false });
    expect("dir" in again).toBe(true);
  });

  it("keeps the state of the old export if the pre-check already fails", async () => {
    const out = join(dir, "vorab");
    // Given: a finished export
    const quiet = fakeWebContents();
    await runExport(store, quiet, sessionId, out, { video: false });
    const lastExport = store.getExportRecord(sessionId);
    expect(lastExport).not.toBeNull();

    // When: the .docx is not writable (as if open in Word; as a folder, so that it also fails as root)
    const docx = join(
      lastExport!.dir,
      lastExport!.files.find((file) => file.endsWith(".docx"))!,
    );
    rmSync(docx);
    mkdirSync(docx);
    await expect(runExport(store, quiet, sessionId, out, { video: false })).rejects.toThrow();
    // Then: nothing was written; state and “Erneut ausgeben” (export again) including the folder remain
    expect(store.getExportRecord(sessionId)).toEqual(lastExport);
    expect(
      existsSync(
        join(
          lastExport!.dir,
          lastExport!.files.find((file) => file.endsWith(".xlsx"))!,
        ),
      ),
    ).toBe(true);
    expect(isExportRunning()).toBe(false);
  });
});
