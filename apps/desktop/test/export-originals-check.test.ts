/**
 * Issue #116: checking the originals is the first step of the export, after choosing the folder. If it finds something,
 * the export stops before anything is written and returns the chosen folder.
 */
import { existsSync, mkdirSync, mkdtempSync, openSync, renameSync, rmSync, writeSync, closeSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore } from "@feldspur/core";
import { applyImport, scanPaths } from "@feldspur/media";
import { afterAll, beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { hasFFmpeg, makeSyncVideo } from "../../../packages/media/test/fixtures.ts";
import { IPC, type ExportProgress } from "../src/shared/api.ts";
import { fakeWebContents } from "./fake-webcontents.ts";
import { fakePowerSaveBlocker } from "./power-blocker.ts";

const userData = mkdtempSync(join(tmpdir(), "feldspur-userdata-"));
const power = vi.hoisted(() => ({ blocker: null as unknown as ReturnType<typeof fakePowerSaveBlocker> }));
vi.mock("electron", () => ({
  app: { getPath: () => userData },
  ipcMain: { on: () => {}, handle: () => {} },
  powerSaveBlocker: (power.blocker = fakePowerSaveBlocker()),
}));
const { cancelExport, isExportRunning, runExport } = await import("../src/main/export.ts");
const { getExportStatus } = await import("../src/main/export-settings.ts");

describe.skipIf(!hasFFmpeg())("export: checking originals as the first step", () => {
  let dir: string;
  let video: string;
  let store: ProjectStore;
  let sessionId: string;

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), "feldspur-check-"));
    const raw = join(dir, "roh");
    mkdirSync(raw);
    video = join(raw, "C0001.MP4");
    makeSyncVideo(video, { seconds: 4, creationTime: "2026-09-14T08:18:47.000000Z" });
    store = ProjectStore.open(":memory:");
    sessionId = store.addSession({ title: "Testmarkt", date: "2026-09-14", extra: {} }).id;
    applyImport(store, sessionId, await scanPaths([raw]));
  });
  afterAll(() => {
    store?.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    rmSync(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  const createProgressRecorder = () => {
    const steps: ExportProgress[] = [];
    const wc = fakeWebContents(
      (channel: string, progress: ExportProgress) => channel === IPC.exportProgress && steps.push(progress),
    );
    return { steps, wc };
  };

  it("checks the originals first (progress in bytes) and then exports", async () => {
    const { steps, wc } = createProgressRecorder();
    // When: exporting
    const result = await runExport(store, wc, sessionId, join(dir, "ok"), { video: false });
    expect("files" in result).toBe(true);
    // Then: the check is the first step and counts the file's bytes
    expect(steps[0]?.step).toBe("originalsCheck");
    const checks = steps.filter((step) => step.step === "originalsCheck");
    expect(checks.at(-1)).toMatchObject({ done: checks.at(-1)!.total });
    expect(checks.at(-1)!.total).toBe(store.listSources(sessionId)[0]!.sizeBytes);
    // Then: all check steps come before the first step that writes
    const firstOther = steps.findIndex((step) => step.step !== "originalsCheck");
    expect(steps.slice(firstOther).some((step) => step.step === "originalsCheck")).toBe(false);
  });

  it("stops on a changed original without writing, and names the chosen folder", async () => {
    // Given: the video has the same size but different content (only the checksum finds that)
    const fd = openSync(video, "r+");
    writeSync(fd, Buffer.from("FELDSPUR"), 0, 8, 2000);
    closeSync(fd);
    // When: exporting, the export stops without creating the folder, and names it
    const parent = join(dir, "veraendert");
    const result = await runExport(store, createProgressRecorder().wc, sessionId, parent, { video: false });
    expect(result).toMatchObject({ parentDir: parent, originals: { blocking: [], warnings: [expect.any(String)] } });
    expect(existsSync(parent)).toBe(false);
    expect(isExportRunning()).toBe(false);

    // When: “Trotzdem ausgeben” (export anyway) is chosen, the export follows after the same check
    const again = await runExport(store, createProgressRecorder().wc, sessionId, parent, {
      video: false,
      acceptOriginals: true,
    });
    expect("files" in again).toBe(true);
    // Then: the export counts as current (the check changes nothing in the state)
    expect(getExportStatus(store, sessionId, { video: false })?.changeReasons).toEqual([]);
  });

  it("stops on a missing required file even with acceptOriginals", async () => {
    // Given: the video has disappeared
    const away = `${video}.weg`;
    renameSync(video, away);
    try {
      // When: exporting anyway, the export stops without writing
      const result = await runExport(store, createProgressRecorder().wc, sessionId, join(dir, "fehlt"), {
        video: true,
        acceptOriginals: true,
      });
      expect(result).toMatchObject({ originals: { blocking: [expect.any(String)] } });
      expect(existsSync(join(dir, "fehlt"))).toBe(false);
    } finally {
      renameSync(away, video);
    }
  });

  it("can be cancelled already during the check", async () => {
    // Given: the file has a new timestamp, so the checksum does not come from the cache
    const fd = openSync(video, "r+");
    writeSync(fd, Buffer.from("feldspur"), 0, 8, 2000);
    closeSync(fd);
    // When: cancelled during the check
    const wc = fakeWebContents((channel: string, progress: ExportProgress) => {
      if (channel === IPC.exportProgress && progress.step === "originalsCheck") cancelExport(sessionId);
    });
    const result = await runExport(store, wc, sessionId, join(dir, "abbruch"), { video: false });
    // Then: the app reports the cancellation and has written nothing
    expect(result).toEqual({ cancelled: true, exportFiles: [] });
    expect(existsSync(join(dir, "abbruch"))).toBe(false);
    expect(isExportRunning()).toBe(false);
  });
});
