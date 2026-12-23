/**
 * Resolution and frame rate of the montage video per project (issue #250, `apps/desktop/src/main/montage-format.ts`):
 * stored in the project file, can be undone, apply to export, export state and size estimate.
 */
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore } from "@feldspur/core";
import { applyImport, scanPaths } from "@feldspur/media";
import { describe, expect, it, vi } from "vite-plus/test";
import { hasFFmpeg, makeSyncVideo } from "../../../packages/media/test/fixtures.ts";
import { fakePowerSaveBlocker } from "./power-blocker.ts";

const userData = mkdtempSync(join(tmpdir(), "feldspur-format-"));
vi.mock("electron", () => ({
  app: { getPath: () => userData },
  ipcMain: { on: () => {}, handle: () => {} },
  powerSaveBlocker: fakePowerSaveBlocker(),
}));
const { getProjectFormat, setProjectFormat } = await import("../src/main/montage-format.ts");
const { getExportSettings } = await import("../src/main/export-settings.ts");
const { getSessionTranscriptPreview } = await import("../src/main/export-preview.ts");

describe("montage video format per project", () => {
  it("without a choice 1280 × 720 at 25 frames/s, as before", () => {
    const store = ProjectStore.open(":memory:");
    expect(getProjectFormat(store)).toEqual({ height: 720, fps: 25, quality: "balanced" });
    store.close();
  });

  it("stays in the project file and applies again after opening", () => {
    // Given: a project on disk in which 640 × 360 at 10 frames/s is chosen
    const dir = mkdtempSync(join(tmpdir(), "feldspur-format-project-"));
    const path = join(dir, "Projekt.feldspur");
    const store = ProjectStore.create(path, { name: "Projekt" });
    setProjectFormat(store, { height: 360, fps: 10, quality: "balanced" });
    store.close();
    // When: it is reopened, the choice still applies
    const again = ProjectStore.open(path);
    expect(getProjectFormat(again)).toEqual({ height: 360, fps: 10, quality: "balanced" });
    again.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  it("can be undone and redone", () => {
    const store = ProjectStore.open(":memory:");
    // When: the format is changed as a step (like the IPC call)
    store.history.record("Videoeinstellungen geändert", () =>
      setProjectFormat(store, { height: 1080, fps: 30, quality: "balanced" }),
    );
    expect(getProjectFormat(store)).toEqual({ height: 1080, fps: 30, quality: "balanced" });
    // When: undone, the default again; redone, the choice again
    expect(store.history.undo()).toBe("Videoeinstellungen geändert");
    expect(getProjectFormat(store)).toEqual({ height: 720, fps: 25, quality: "balanced" });
    store.history.redo();
    expect(getProjectFormat(store)).toEqual({ height: 1080, fps: 30, quality: "balanced" });
    store.close();
  });

  it("does not accept invalid values", () => {
    const store = ProjectStore.open(":memory:");
    setProjectFormat(store, { height: 480, fps: 60, quality: "balanced" });
    expect(getProjectFormat(store)).toEqual({ height: 720, fps: 25, quality: "balanced" });
    store.setMeta("montage_format", "not JSON");
    expect(getProjectFormat(store)).toEqual({ height: 720, fps: 25, quality: "balanced" });
    store.close();
  });

  it("the export settings follow the project; an explicit value takes precedence", () => {
    // Given: a session in a project with 960 × 540 at 15 frames/s
    const store = ProjectStore.open(":memory:");
    const sessionId = store.addSession({ title: "Testmarkt", date: "2026-09-14", extra: {} }).id;
    setProjectFormat(store, { height: 540, fps: 15, quality: "balanced" });
    // Then: the export settings take it over
    expect(getExportSettings(store, sessionId, { video: true })).toMatchObject({ videoHeight: 540, videoFps: 15 });
    expect(getExportSettings(store, sessionId, { video: true, videoHeight: 1080, videoFps: 30 })).toMatchObject({
      videoHeight: 1080,
      videoFps: 30,
    });
    store.close();
  });
});

describe.skipIf(!hasFFmpeg())("size estimate in the chosen format", () => {
  it("estimates the video in 640 × 360 smaller than in 1280 × 720", async () => {
    // Given: a session with a short video
    const dir = mkdtempSync(join(tmpdir(), "feldspur-format-size-"));
    const raw = join(dir, "roh");
    mkdirSync(raw);
    makeSyncVideo(join(raw, "C0001.MP4"), { seconds: 8, creationTime: "2026-09-14T08:18:47.000000Z" });
    const store = ProjectStore.open(":memory:");
    const sessionId = store.addSession({ title: "Testmarkt", date: "2026-09-14", extra: {} }).id;
    applyImport(store, sessionId, await scanPaths([raw]));
    const standard = getSessionTranscriptPreview(store, sessionId).videoBytes.video;
    // When: the project is switched to 640 × 360 at 10 frames/s, the estimate drops clearly
    setProjectFormat(store, { height: 360, fps: 10, quality: "balanced" });
    expect(getSessionTranscriptPreview(store, sessionId).videoBytes.video).toBeLessThan(standard / 3);
    store.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });
});
