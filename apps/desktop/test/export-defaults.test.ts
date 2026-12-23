/**
 * The project's defaults for the export (`apps/desktop/src/main/export-defaults.ts`) and the estimate of how long a
 * montage video takes (`export-duration.ts`).
 */
import { ProjectStore } from "@feldspur/core";
import { DEFAULT_FORMAT } from "@feldspur/media";
import { describe, expect, it } from "vite-plus/test";
import { getExportDefaults } from "../src/main/export-defaults.ts";
import { estimateMontageRenderDurationMs, learnMontageRenderDuration } from "../src/main/export-duration.ts";
import { setProjectFormat } from "../src/main/montage-format.ts";

describe("the project's defaults for the export", () => {
  it("are those of a new project, with the stored resolution and frame rate", () => {
    // Given: a project in which only the format was chosen
    const store = ProjectStore.open(":memory:");
    setProjectFormat(store, { height: 540, fps: 15, quality: "balanced" });
    // Then
    expect(getExportDefaults(store)).toMatchObject({
      video: true,
      viewer: true,
      originals: false,
      videoHeight: 540,
      videoFps: 15,
      videoQuality: "balanced",
      outputDir: null,
      outputLanguage: "de",
    });
    store.close();
  });
});

describe("the estimate of how long a montage video takes", () => {
  it("is unknown", () => {
    learnMontageRenderDuration(60_000, DEFAULT_FORMAT, 30_000);
    expect(estimateMontageRenderDurationMs(60_000, DEFAULT_FORMAT)).toBeNull();
  });
});
