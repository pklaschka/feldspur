/**
 * How long a montage video takes (`apps/desktop/src/main/export-duration.ts`): learned from the last ones rendered,
 * null as long as nothing is known.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { toMilliseconds } from "@feldspur/core/time";
import { DEFAULT_FORMAT, type MontageFormat } from "@feldspur/media";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const userData = mkdtempSync(join(tmpdir(), "feldspur-duration-"));
vi.mock("electron", () => ({ app: { getPath: () => userData } }));
const { estimateMontageRenderDurationMs, learnMontageRenderDuration } = await import("../src/main/export-duration.ts");

const estimateFilePath = join(userData, "dauerschaetzung.json");
const HOUR_DURATION_MS = toMilliseconds({ hours: 1 });
const SMALL_FORMAT: MontageFormat = { height: 360, fps: 25, quality: "balanced" };

beforeEach(() => rmSync(estimateFilePath, { force: true }));

describe("the estimate of how long a montage video takes", () => {
  it("is unknown while no video was rendered", () => {
    expect(estimateMontageRenderDurationMs(HOUR_DURATION_MS, DEFAULT_FORMAT)).toBeNull();
  });

  it("follows the last video: twice as long a montage takes twice as long, a quarter of the pixels a quarter", () => {
    // Given: one hour of montage took ten minutes
    learnMontageRenderDuration(HOUR_DURATION_MS, DEFAULT_FORMAT, toMilliseconds({ minutes: 10 }));
    // Then
    expect(estimateMontageRenderDurationMs(2 * HOUR_DURATION_MS, DEFAULT_FORMAT)).toBe(toMilliseconds({ minutes: 20 }));
    expect(estimateMontageRenderDurationMs(HOUR_DURATION_MS, SMALL_FORMAT)).toBe(toMilliseconds({ seconds: 150 }));
  });

  it("learns the same from a small format as from the default one", () => {
    learnMontageRenderDuration(HOUR_DURATION_MS, SMALL_FORMAT, toMilliseconds({ seconds: 150 }));
    expect(estimateMontageRenderDurationMs(HOUR_DURATION_MS, DEFAULT_FORMAT)).toBe(toMilliseconds({ minutes: 10 }));
  });

  it("keeps the last five videos", () => {
    // Given: a slow one, then five fast ones
    learnMontageRenderDuration(HOUR_DURATION_MS, DEFAULT_FORMAT, HOUR_DURATION_MS);
    for (let runIndex = 0; runIndex < 5; runIndex++)
      learnMontageRenderDuration(HOUR_DURATION_MS, DEFAULT_FORMAT, toMilliseconds({ minutes: 6 }));
    // Then: the slow one no longer counts
    expect(JSON.parse(readFileSync(estimateFilePath, "utf8")).ratios).toHaveLength(5);
    expect(estimateMontageRenderDurationMs(HOUR_DURATION_MS, DEFAULT_FORMAT)).toBe(toMilliseconds({ minutes: 6 }));
  });

  it("skips nonsense in the file and an empty montage", () => {
    writeFileSync(estimateFilePath, JSON.stringify({ ratios: ["x", 0.5, -1, null] }));
    learnMontageRenderDuration(0, DEFAULT_FORMAT, 1000);
    expect(estimateMontageRenderDurationMs(HOUR_DURATION_MS, DEFAULT_FORMAT)).toBe(HOUR_DURATION_MS / 2);
    writeFileSync(estimateFilePath, "not JSON");
    expect(estimateMontageRenderDurationMs(HOUR_DURATION_MS, DEFAULT_FORMAT)).toBeNull();
  });
});
