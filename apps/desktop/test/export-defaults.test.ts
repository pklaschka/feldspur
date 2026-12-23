/**
 * The project's defaults for the export (`apps/desktop/src/main/export-defaults.ts`): stored in the project file, can
 * be undone, apply to the export settings and the size estimate. The last part needs ffmpeg, otherwise skipped.
 */
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ExportDefaults, ProjectStore } from "@feldspur/core";
import { applyImport, scanPaths } from "@feldspur/media";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { hasFFmpeg, makeSyncVideo } from "../../../packages/media/test/fixtures.ts";
import { fakePowerSaveBlocker } from "./power-blocker.ts";

const userData = mkdtempSync(join(tmpdir(), "feldspur-export-defaults-"));
vi.mock("electron", () => ({
  app: { getPath: () => userData },
  ipcMain: { on: () => {}, handle: () => {} },
  powerSaveBlocker: fakePowerSaveBlocker(),
}));
const { getExportDefaults, setExportDefaults } = await import("../src/main/export-defaults.ts");
const { getExportSettings } = await import("../src/main/export-settings.ts");
const { getSessionOutputOverview } = await import("../src/main/session-output-overview.ts");

const STEP_LABEL = "Vorgaben für die Ausgabe geändert";
const removeDir = (dir: string) => rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });

describe("the project's defaults for the export", () => {
  let store: ProjectStore;
  beforeEach(() => {
    store = ProjectStore.open(":memory:");
  });
  afterEach(() => store.close());

  it("are those of a new project without a choice", () => {
    expect(getExportDefaults(store)).toEqual({
      video: true,
      viewer: true,
      readme: true,
      changeLog: true,
      manifest: true,
      mixAudio: true,
      deviceTracks: true,
      realtime: true,
      roCrate: false,
      originals: false,
      resolve: false,
      videoHeight: 720,
      videoFps: 25,
      videoQuality: "balanced",
      outputDir: null,
      outputLanguage: "de",
    });
  });

  it("stay in the project file and apply again after opening", () => {
    // Given: a project on disk with a chosen folder, format and switch
    const dir = mkdtempSync(join(tmpdir(), "feldspur-export-defaults-project-"));
    const path = join(dir, "Projekt.feldspur");
    const storeOnDisk = ProjectStore.create(path, { name: "Projekt" });
    const chosen = { outputDir: "/Ausgabe", videoHeight: 360, videoQuality: "small", originals: true } as const;
    const exportDefaults = setExportDefaults(storeOnDisk, chosen);
    storeOnDisk.close();
    // When: it is reopened
    const reopenedStore = ProjectStore.open(path);
    // Then: the choice still applies, everything else is as in a new project
    expect(getExportDefaults(reopenedStore)).toEqual({ ...ExportDefaults.parse({}), ...chosen });
    expect(getExportDefaults(reopenedStore)).toEqual(exportDefaults);
    reopenedStore.close();
    removeDir(dir);
  });

  it("can be undone and redone", () => {
    // When: the quality is changed as a step (like the IPC call)
    store.history.record(STEP_LABEL, () => setExportDefaults(store, { videoQuality: "high" }));
    expect(getExportDefaults(store).videoQuality).toBe("high");
    // When: undone, the default again; redone, the choice again
    expect(store.history.undo()).toBe(STEP_LABEL);
    expect(getExportDefaults(store).videoQuality).toBe("balanced");
    store.history.redo();
    expect(getExportDefaults(store).videoQuality).toBe("high");
  });

  it("make no step if nothing changes", () => {
    store.history.record(STEP_LABEL, () => setExportDefaults(store, { videoHeight: 720 }));
    expect(store.history.getState().undo).toBeNull();
  });

  it.each`
    before              | patch                             | video    | viewer
    ${{}}               | ${{ video: false }}               | ${false} | ${false}
    ${{ video: false }} | ${{ viewer: true }}               | ${true}  | ${true}
    ${{ video: false }} | ${{ video: true }}                | ${true}  | ${false}
    ${{ video: false }} | ${{ video: true, viewer: true }}  | ${true}  | ${true}
    ${{}}               | ${{ video: false, viewer: true }} | ${false} | ${false}
    ${{}}               | ${{ viewer: false }}              | ${true}  | ${false}
  `(
    "keep the viewer only with the montage video: $before, then $patch",
    ({
      before,
      patch,
      video,
      viewer,
    }: {
      before: Partial<ExportDefaults>;
      patch: Partial<ExportDefaults>;
      video: boolean;
      viewer: boolean;
    }) => {
      setExportDefaults(store, before);
      expect(setExportDefaults(store, patch)).toMatchObject({ video, viewer });
      expect(getExportDefaults(store)).toMatchObject({ video, viewer });
    },
  );

  it("remember one audio track per device while the montage video is switched off", () => {
    setExportDefaults(store, { deviceTracks: true, video: false });
    expect(getExportDefaults(store).deviceTracks).toBe(true);
    expect(setExportDefaults(store, { video: true }).deviceTracks).toBe(true);
  });

  it.each`
    storedJson
    ${"not JSON"}
    ${"[1, 2]"}
    ${"null"}
    ${'{"videoHeight":480,"videoFps":60,"videoQuality":"best","outputDir":7,"video":"yes","outputLanguage":"en"}'}
  `("are those of a new project where $storedJson is stored", ({ storedJson }: { storedJson: string }) => {
    store.setMeta("export_defaults", storedJson);
    expect(getExportDefaults(store)).toEqual(ExportDefaults.parse({}));
  });

  it("keep the valid parts next to invalid ones", () => {
    store.setMeta("export_defaults", JSON.stringify({ videoHeight: 1080, videoFps: null, mixAudio: false }));
    expect(getExportDefaults(store)).toEqual({ ...ExportDefaults.parse({}), videoHeight: 1080, mixAudio: false });
  });

  it("give the export its format; an explicit value takes precedence", () => {
    // Given: a session in a project with 960 × 540 at 15 frames/s in low quality
    const sessionId = store.addSession({ title: "Testmarkt", date: "2026-09-14", extra: {} }).id;
    setExportDefaults(store, { videoHeight: 540, videoFps: 15, videoQuality: "small" });
    // Then: the export settings take it over
    expect(getExportSettings(store, sessionId)).toMatchObject({
      videoHeight: 540,
      videoFps: 15,
      videoQuality: "small",
    });
    expect(
      getExportSettings(store, sessionId, { ...getExportDefaults(store), videoHeight: 1080, videoFps: 30 }),
    ).toMatchObject({
      videoHeight: 1080,
      videoFps: 30,
      videoQuality: "small",
    });
  });
});

describe.skipIf(!hasFFmpeg())("size estimate with the project's defaults", () => {
  it("estimates the video smaller in a smaller format and in lower quality", async () => {
    // Given: a session with a short video
    const dir = mkdtempSync(join(tmpdir(), "feldspur-export-defaults-size-"));
    const raw = join(dir, "roh");
    mkdirSync(raw);
    makeSyncVideo(join(raw, "C0001.MP4"), { seconds: 8, creationTime: "2026-09-14T08:18:47.000000Z" });
    const store = ProjectStore.open(":memory:");
    const sessionId = store.addSession({ title: "Testmarkt", date: "2026-09-14", extra: {} }).id;
    applyImport(store, sessionId, await scanPaths([raw]));
    const estimateVideoBytes = () => getSessionOutputOverview(store, sessionId).montageVideoEstimate.sizeBytes;
    const balancedBytes = estimateVideoBytes();
    // When: the project is switched to the low quality, then also to 640 × 360 at 10 frames/s
    setExportDefaults(store, { videoQuality: "small" });
    const smallBytes = estimateVideoBytes();
    setExportDefaults(store, { videoHeight: 360, videoFps: 10 });
    // Then: the estimate drops each time
    expect(smallBytes).toBeLessThan(balancedBytes);
    expect(estimateVideoBytes()).toBeLessThan(smallBytes / 2);
    store.close();
    removeDir(dir);
  });
});
