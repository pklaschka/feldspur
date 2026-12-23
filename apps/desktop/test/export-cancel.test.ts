/**
 * Exporting a session: cancellation, errors and a reloaded window in the middle of it (`apps/desktop/src/main/export.ts`).
 * Afterwards the recorded state of the last export must never present a half-finished export as current, the way it
 * ended can be asked for, and the computer may sleep again. Needs ffmpeg, otherwise skipped.
 */
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ExportDefaults, ProjectStore } from "@feldspur/core";
import { applyImport, scanPaths } from "@feldspur/media";
import { afterAll, beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { hasFFmpeg, makeSyncVideo } from "../../../packages/media/test/fixtures.ts";
import { openOutputWindow, reloadPage } from "./fake-webcontents.ts";
import { createOutputDir } from "./output-dir.ts";
import { fakePowerSaveBlocker } from "./power-blocker.ts";
import { IPC, type OutputRun } from "../src/shared/api.ts";

const userData = mkdtempSync(join(tmpdir(), "feldspur-userdata-"));
const power = vi.hoisted(() => ({ blocker: null as unknown as ReturnType<typeof fakePowerSaveBlocker> }));
vi.mock("electron", () => ({
  app: { getPath: () => userData },
  ipcMain: { on: () => {}, handle: () => {} },
  powerSaveBlocker: (power.blocker = fakePowerSaveBlocker()),
}));
const { runSessionExport } = await import("../src/main/export.ts");
const { abortExport, getSessionOutputOutcome, isExportRunning } = await import("../src/main/export-run.ts");
const { setWindow } = await import("../src/main/state.ts");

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

  type OutputWindow = ReturnType<typeof openOutputWindow>;
  const openWindow = (...listeners: [((outputRun: OutputRun | null) => void)?, ((channel: string) => void)?]) =>
    openOutputWindow(setWindow, ...listeners);
  const exportInto = (
    parentDir: string,
    { video = false, window = openWindow() }: { video?: boolean; window?: OutputWindow } = {},
  ) =>
    runSessionExport({
      store,
      webContents: window.webContents,
      sessionId,
      parentDir,
      options: { settings: ExportDefaults.parse({ video }) },
    });
  const isRenderingVideo = (outputRun: OutputRun | null) => outputRun?.exportProgress?.step === "montageVideo";
  /** A window in which the person cancels as soon as the montage video is rendered. */
  const openCancellingWindow = () => openWindow((outputRun) => void (isRenderingVideo(outputRun) && abortExport()));
  const getFileNames = (dirName: string) => readdirSync(join(dirName, readdirSync(dirName)[0]!));

  it("ends as cancelled and no longer counts the old export in the same folder as current", async () => {
    // Given: a finished export without video, recorded as the last state in the project file
    const out = createOutputDir(dir, "ausgabe");
    expect(await exportInto(out)).toMatchObject({ kind: "written" });
    expect(store.getExportRecord(sessionId)).toMatchObject({ isIncomplete: false });

    // When: exporting with video into the same folder and cancelling during the video
    const window = openCancellingWindow();
    const outcome = await exportInto(out, { video: true, window });

    // Then: the list of files says which are there, and the half-written video is gone
    expect(outcome).toMatchObject({ kind: "cancelled" });
    const exportFiles = outcome.kind === "cancelled" ? outcome.exportFiles : [];
    expect(exportFiles.find(({ kind }) => kind === "montageVideo")).toMatchObject({ state: "pending" });
    expect(exportFiles.some(({ state }) => state === "active")).toBe(false);
    expect(getFileNames(out).filter((fileName) => fileName.includes(".mp4"))).toEqual([]);
    // And: the export no longer counts as finished, and the window heard that it was being cancelled and is over
    expect(store.getExportRecord(sessionId)).toMatchObject({ isIncomplete: true, tookDurationMs: null });
    expect(window.outputRuns.at(-2)).toMatchObject({ isCancelling: true });
    expect(window.outputRuns.at(-1)).toBeNull();
    expect(isExportRunning()).toBe(false);
    // And: a window that was reloaded meanwhile still learns how it ended
    expect(getSessionOutputOutcome(sessionId)).toEqual(outcome);
  });

  it("is incomplete from the first write on, so a crash does not leave a half one as current", async () => {
    // Given: a finished export in this folder
    const out = createOutputDir(dir, "absturz");
    await exportInto(out);
    // When: exporting again with video, looking at the record during the video
    let recordDuringVideo: unknown = null;
    const window = openWindow((outputRun) => {
      if (!isRenderingVideo(outputRun)) return;
      recordDuringVideo ??= store.getExportRecord(sessionId);
      abortExport();
    });
    await exportInto(out, { video: true, window });
    // Then
    expect(recordDuringVideo).toMatchObject({ isIncomplete: true });
  });

  it("leaves the record of an export into another folder alone when the new one is cancelled", async () => {
    // Given: a finished export elsewhere
    await exportInto(createOutputDir(dir, "woanders"));
    const lastExport = store.getExportRecord(sessionId);
    // When
    await exportInto(createOutputDir(dir, "neuer-ort"), { video: true, window: openCancellingWindow() });
    // Then: that folder is untouched and still what it was
    expect(store.getExportRecord(sessionId)).toEqual(lastExport);
  });

  it("keeps the computer awake during the export and releases it afterwards (issue #142)", async () => {
    // Given
    const seen: { types: string[]; throttling: boolean }[] = [];
    const window: OutputWindow = openWindow((outputRun) => {
      if (outputRun)
        seen.push({
          types: [...power.blocker.active.values()],
          throttling: window.webContents.getBackgroundThrottling(),
        });
    });
    // When: exporting
    await exportInto(createOutputDir(dir, "wach"), { window });
    // Then: the computer stays awake at every step and the window unthrottled; afterwards both are released
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every(({ types, throttling }) => types.join() === "prevent-app-suspension" && !throttling)).toBe(true);
    expect(power.blocker.active.size).toBe(0);
    expect(window.webContents.getBackgroundThrottling()).toBe(true);
  });

  it("releases the computer also after a cancellation", async () => {
    await exportInto(createOutputDir(dir, "wach-abbruch"), { video: true, window: openCancellingWindow() });
    expect(power.blocker.active.size).toBe(0);
  });

  it("fails instead of hanging when the UI reloads during the overlays (issue #137)", async () => {
    // Given: a UI that gets the request for overlays, never answers and reloads instead
    const out = createOutputDir(dir, "reloaded");
    const window: OutputWindow = openWindow(undefined, (channel) => {
      if (channel === IPC.overlayRequest) queueMicrotask(() => reloadPage(window.webContents));
    });
    // When
    const outcome = await exportInto(out, { video: true, window });
    // Then: the reason and the files are kept for the page that was loaded anew
    expect(outcome).toMatchObject({
      kind: "failed",
      parentDir: out,
      error: { code: "main/export-renderer-bridge.surfaceGone" },
    });
    expect(getSessionOutputOutcome(sessionId)).toEqual(outcome);
    expect(isExportRunning()).toBe(false);
    // And: the next export is possible again
    expect(await exportInto(out)).toMatchObject({ kind: "written" });
  });

  it("goes on without a montage video when the UI reloads", async () => {
    // Given: a UI that reloads with every step
    const window: OutputWindow = openWindow((outputRun) => {
      if (outputRun?.exportProgress) reloadPage(window.webContents);
    });
    // When, Then
    expect(await exportInto(createOutputDir(dir, "neu-geladen"), { window })).toMatchObject({ kind: "written" });
  });

  it("does not take a frame that loads in the page, or a change of room, for a reload", async () => {
    // Given: during the overlays a frame and another room open, then the person cancels
    const window: OutputWindow = openWindow(undefined, (channel) => {
      if (channel !== IPC.overlayRequest) return;
      window.webContents.emit("did-start-loading");
      window.webContents.emit("did-start-navigation", { isMainFrame: false, isSameDocument: false });
      window.webContents.emit("did-start-navigation", { isMainFrame: true, isSameDocument: true });
      setTimeout(abortExport, 20);
    });
    // When, Then: it ran until then
    expect(await exportInto(createOutputDir(dir, "raumwechsel"), { video: true, window })).toMatchObject({
      kind: "cancelled",
    });
  });

  it("keeps the state of the old export if the pre-check already fails", async () => {
    // Given: a finished export whose .docx is not writable (as if open in Word; as a folder, so that it also fails as
    // root)
    const out = createOutputDir(dir, "vorab");
    await exportInto(out);
    const lastExport = store.getExportRecord(sessionId)!;
    const getPath = (extension: string) =>
      join(
        lastExport.dir,
        lastExport.files.find((fileName) => fileName.endsWith(extension))!,
      );
    rmSync(getPath(".docx"));
    mkdirSync(getPath(".docx"));
    // When
    store.updateSession(sessionId, { place: "Südstadt" });
    expect(await exportInto(out)).toMatchObject({ kind: "failed", parentDir: out });
    // Then: nothing was written; state and “Erneut ausgeben” (export again) including the folder remain
    expect(store.getExportRecord(sessionId)).toEqual(lastExport);
    expect(existsSync(getPath(".xlsx"))).toBe(true);
    expect(isExportRunning()).toBe(false);
  });

  it("creates nothing where the output folder and its drive are missing", async () => {
    // Given: a folder on a drive that is not connected
    const missingDrive = join(dir, "laufwerk");
    // When
    const outcome = await exportInto(join(missingDrive, "Ausgabe"));
    // Then
    expect(outcome).toMatchObject({ kind: "failed", error: { code: "media/export.outputDirMissing" } });
    expect(existsSync(missingDrive)).toBe(false);
  });
});
