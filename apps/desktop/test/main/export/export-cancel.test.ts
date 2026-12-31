/**
 * Exporting a session: cancellation, errors and a reloaded window in the middle of it
 * (`apps/desktop/src/main/export/scopes/session-export.ts`). Afterwards the recorded state of the last export must never present a
 * half-finished export as current, the way it ended can be asked for, and the computer may sleep again. Needs ffmpeg,
 * otherwise skipped.
 */
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectExportDefaults, ProjectStore } from "@feldspur/core";
import { applyImport, scanPaths } from "@feldspur/media";
import { afterAll, beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { hasFFmpeg, makeSyncVideo } from "../../../../../packages/media/test/fixtures.ts";
import { openExportWindow, reloadPage } from "../../mock-webcontents.ts";
import { createExportFolder } from "./export-folder.ts";
import { mockPowerSaveBlocker } from "../../power-blocker.ts";
import { IPC, type ExportRun } from "../../../src/shared/api/index.ts";

const userData = mkdtempSync(join(tmpdir(), "feldspur-userdata-"));
const power = vi.hoisted(() => ({ blocker: null as unknown as ReturnType<typeof mockPowerSaveBlocker> }));
vi.mock("electron", () => ({
  app: { getPath: () => userData },
  ipcMain: { on: () => {}, handle: () => {} },
  powerSaveBlocker: (power.blocker = mockPowerSaveBlocker()),
}));
const { runSessionExport } = await import("../../../src/main/export/scopes/session-export.ts");
const { abortExport, getSessionExportOutcome, isExportRunning } =
  await import("../../../src/main/export/export-run.ts");
const { setWindow } = await import("../../../src/main/window/main-window.ts");

describe.skipIf(!hasFFmpeg())("export into the same folder: cancellation and errors", () => {
  let folder: string;
  let store: ProjectStore;
  let sessionId: string;

  beforeAll(async () => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-cancel-"));
    const raw = join(folder, "roh");
    mkdirSync(raw);
    makeSyncVideo(join(raw, "C0001.MP4"), { seconds: 20, creationTime: "2026-09-14T08:18:47.000000Z" });
    store = ProjectStore.open(":memory:");
    sessionId = store.addSession({ title: "Testmarkt", date: "2026-09-14", extra: {} }).id;
    applyImport(store, sessionId, await scanPaths([raw]));
  });
  afterAll(() => {
    store?.close();
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    rmSync(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  type ExportWindow = ReturnType<typeof openExportWindow>;
  const openWindow = (...listeners: [((exportRun: ExportRun | null) => void)?, ((channel: string) => void)?]) =>
    openExportWindow(setWindow, ...listeners);
  const exportInto = (
    targetExportFolder: string,
    { video = false, window = openWindow() }: { video?: boolean; window?: ExportWindow } = {},
  ) =>
    runSessionExport({
      store,
      webContents: window.webContents,
      sessionId,
      targetExportFolder,
      sessionExportOptions: { exportSettings: ProjectExportDefaults.parse({ video }), overrides: { videoHeight: 540 } },
    });
  const isRenderingVideo = (exportRun: ExportRun | null) => exportRun?.exportProgress?.exportStep === "montageVideo";
  /** A window in which the person cancels as soon as the montage video is rendered. */
  const openCancellingWindow = () => openWindow((exportRun) => void (isRenderingVideo(exportRun) && abortExport()));
  const getFileNames = (folderName: string) => readdirSync(join(folderName, readdirSync(folderName)[0]!));

  it("ends as cancelled and no longer counts the old export in the same folder as current", async () => {
    // Given: a finished export without video, recorded as the last state in the project file
    const out = createExportFolder(folder, "ausgabe");
    expect(await exportInto(out)).toMatchObject({ outcomeKind: "written" });
    expect(store.getExportRecord(sessionId)).toMatchObject({ isIncomplete: false });

    // When: exporting with video into the same folder and cancelling during the video
    const window = openCancellingWindow();
    const outcome = await exportInto(out, { video: true, window });

    // Then: the list of files says which are there, and the half-written video is gone
    expect(outcome).toMatchObject({ outcomeKind: "cancelled", overrides: { videoHeight: 540 } });
    const exportFiles = outcome.outcomeKind === "cancelled" ? outcome.exportFiles : [];
    expect(exportFiles.find(({ exportFileKind }) => exportFileKind === "montageVideo")).toMatchObject({
      state: "pending",
    });
    expect(exportFiles.some(({ state }) => state === "active")).toBe(false);
    // And: what is finished has the size it has in the folder
    const transcriptName = getFileNames(out).find((fileName) => fileName.endsWith(".docx"))!;
    expect(exportFiles.find(({ exportFileKind }) => exportFileKind === "sessionTranscript")?.sizeBytes).toBe(
      statSync(join(out, readdirSync(out)[0]!, transcriptName)).size,
    );
    expect(getFileNames(out).filter((fileName) => fileName.includes(".mp4"))).toEqual([]);
    // And: the export no longer counts as finished, and the window was told that it was being cancelled and is over
    expect(store.getExportRecord(sessionId)).toMatchObject({ isIncomplete: true, tookDurationMs: null });
    expect(window.exportRuns.at(-2)).toMatchObject({ isCancelling: true });
    expect(window.exportRuns.at(-1)).toBeNull();
    expect(isExportRunning()).toBe(false);
    // And: a window that was reloaded meanwhile still learns how it ended
    expect(getSessionExportOutcome(sessionId)).toEqual(outcome);
  });

  it("is incomplete from the first write on, so a crash does not leave a half one as current", async () => {
    // Given: a finished export in this folder
    const out = createExportFolder(folder, "absturz");
    await exportInto(out);
    // When: exporting again with video, looking at the record during the video
    let recordDuringVideo: unknown = null;
    const window = openWindow((exportRun) => {
      if (!isRenderingVideo(exportRun)) return;
      recordDuringVideo ??= store.getExportRecord(sessionId);
      abortExport();
    });
    await exportInto(out, { video: true, window });
    // Then
    expect(recordDuringVideo).toMatchObject({ isIncomplete: true });
  });

  it("leaves the record of an export into another folder alone when the new one is cancelled", async () => {
    // Given: a finished export elsewhere
    await exportInto(createExportFolder(folder, "woanders"));
    const lastExport = store.getExportRecord(sessionId);
    // When
    await exportInto(createExportFolder(folder, "neuer-ort"), { video: true, window: openCancellingWindow() });
    // Then: that folder is untouched and still what it was
    expect(store.getExportRecord(sessionId)).toEqual(lastExport);
  });

  it("keeps the computer awake during the export and releases it afterwards (issue #142)", async () => {
    // Given
    const seen: { types: string[]; throttling: boolean }[] = [];
    const window: ExportWindow = openWindow((exportRun) => {
      if (exportRun)
        seen.push({
          types: [...power.blocker.active.values()],
          throttling: window.webContents.getBackgroundThrottling(),
        });
    });
    // When: exporting
    await exportInto(createExportFolder(folder, "wach"), { window });
    // Then: the computer stays awake at every step and the window unthrottled; afterwards both are released
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every(({ types, throttling }) => types.join() === "prevent-app-suspension" && !throttling)).toBe(true);
    expect(power.blocker.active.size).toBe(0);
    expect(window.webContents.getBackgroundThrottling()).toBe(true);
  });

  it("releases the computer also after a cancellation", async () => {
    await exportInto(createExportFolder(folder, "wach-abbruch"), { video: true, window: openCancellingWindow() });
    expect(power.blocker.active.size).toBe(0);
  });

  it("fails instead of hanging when the UI reloads during the overlays (issue #137)", async () => {
    // Given: a UI that gets the request for overlays, never answers and reloads instead
    const out = createExportFolder(folder, "reloaded");
    const window: ExportWindow = openWindow(undefined, (channel) => {
      if (channel === IPC.overlayRequest) queueMicrotask(() => reloadPage(window.webContents));
    });
    // When
    const outcome = await exportInto(out, { video: true, window });
    // Then: the reason and the files are kept for the page that was loaded anew
    expect(outcome).toMatchObject({
      outcomeKind: "failed",
      targetExportFolder: out,
      error: { code: "main/export-renderer-bridge.surfaceGone" },
    });
    expect(getSessionExportOutcome(sessionId)).toEqual(outcome);
    expect(isExportRunning()).toBe(false);
    // And: the next export is possible again
    expect(await exportInto(out)).toMatchObject({ outcomeKind: "written" });
  });

  it("goes on without a montage video when the UI reloads", async () => {
    // Given: a UI that reloads with every step
    const window: ExportWindow = openWindow((exportRun) => {
      if (exportRun?.exportProgress) reloadPage(window.webContents);
    });
    // When, Then
    expect(await exportInto(createExportFolder(folder, "neu-geladen"), { window })).toMatchObject({
      outcomeKind: "written",
    });
  });

  it("does not take a frame that loads in the page, or a change of room, for a reload", async () => {
    // Given: during the overlays a frame and another room open, then the person cancels
    const window: ExportWindow = openWindow(undefined, (channel) => {
      if (channel !== IPC.overlayRequest) return;
      window.webContents.emit("did-start-loading");
      window.webContents.emit("did-start-navigation", { isMainFrame: false, isSameDocument: false });
      window.webContents.emit("did-start-navigation", { isMainFrame: true, isSameDocument: true });
      setTimeout(abortExport, 20);
    });
    // When, Then: it ran until then
    expect(await exportInto(createExportFolder(folder, "raumwechsel"), { video: true, window })).toMatchObject({
      outcomeKind: "cancelled",
    });
  });

  it("keeps the state of the old export if the pre-check already fails", async () => {
    // Given: a finished export whose .docx is not writable (as if open in Word; as a folder, so that it also fails as
    // root)
    const out = createExportFolder(folder, "vorab");
    await exportInto(out);
    const lastExport = store.getExportRecord(sessionId)!;
    const getPath = (extension: string) =>
      join(
        lastExport.folder,
        lastExport.files.find((fileName) => fileName.endsWith(extension))!,
      );
    rmSync(getPath(".docx"));
    mkdirSync(getPath(".docx"));
    // When
    store.updateSession(sessionId, { place: "Südstadt" });
    expect(await exportInto(out)).toMatchObject({ outcomeKind: "failed", targetExportFolder: out });
    // Then: nothing was written; state and “Erneut ausgeben” (export again) including the folder remain
    expect(store.getExportRecord(sessionId)).toEqual(lastExport);
    expect(existsSync(getPath(".xlsx"))).toBe(true);
    expect(isExportRunning()).toBe(false);
  });

  it("creates nothing where the export folder and its drive are missing", async () => {
    // Given: a folder on a drive that is not connected
    const missingDrive = join(folder, "laufwerk");
    // When
    const outcome = await exportInto(join(missingDrive, "Ausgabe"));
    // Then
    expect(outcome).toMatchObject({ outcomeKind: "failed", error: { code: "media/export.exportFolderMissing" } });
    expect(existsSync(missingDrive)).toBe(false);
  });
});
