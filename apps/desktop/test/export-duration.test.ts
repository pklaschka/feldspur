/**
 * How long an export takes (`apps/desktop/src/main/export-duration.ts`): learned from the last rendered montage videos,
 * null as long as nothing is known, and the remaining time of a running export.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { toMilliseconds } from "@feldspur/core/time";
import { DEFAULT_FORMAT, type MontageFormat } from "@feldspur/media";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const userData = mkdtempSync(join(tmpdir(), "feldspur-duration-"));
vi.mock("electron", () => ({ app: { getPath: () => userData } }));
const {
  estimateExportDurationMs,
  estimateMontageRenderDurationMs,
  estimateRemainingExportDurationMs,
  learnMontageRenderDuration,
} = await import("../src/main/export-duration.ts");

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

describe("the estimate of how long an export takes", () => {
  const montageVideo = { montageDurationMs: HOUR_DURATION_MS, montageFormat: DEFAULT_FORMAT };

  it("is unknown with a montage video while none was rendered", () => {
    expect(estimateExportDurationMs({ montageVideo, originalsBytes: 0 })).toBeNull();
  });

  it("counts half a minute for the other files, also without a rendered video", () => {
    expect(estimateExportDurationMs({ montageVideo: null, originalsBytes: 0 })).toBe(toMilliseconds({ seconds: 30 }));
  });

  it("adds the video and the copies of the originals", () => {
    learnMontageRenderDuration(HOUR_DURATION_MS, DEFAULT_FORMAT, toMilliseconds({ minutes: 10 }));
    // 9 GB at 150 MB per second are one minute.
    expect(estimateExportDurationMs({ montageVideo, originalsBytes: 9_000_000_000 })).toBe(
      toMilliseconds({ minutes: 11, seconds: 30 }),
    );
  });
});

describe("the remaining time of a running export", () => {
  it.each`
    estimatedMinutes | doneFraction | elapsedSeconds | remainingMinutes | because
    ${20}            | ${0}         | ${0}           | ${20}            | ${"the estimate holds from the start"}
    ${20}            | ${0.75}      | ${10}          | ${5}             | ${"a quarter of the estimate is open"}
    ${20}            | ${1}         | ${1200}        | ${0}             | ${"everything is done"}
    ${null}          | ${0.5}       | ${59}          | ${null}          | ${"the run is too young to say"}
    ${null}          | ${0.25}      | ${60}          | ${3}             | ${"the rest takes as long as the start"}
    ${null}          | ${0}         | ${600}         | ${null}          | ${"nothing is done yet"}
  `(
    "is $remainingMinutes min with $doneFraction done after $elapsedSeconds s: $because",
    ({
      estimatedMinutes,
      doneFraction,
      elapsedSeconds,
      remainingMinutes,
    }: {
      estimatedMinutes: number | null;
      doneFraction: number;
      elapsedSeconds: number;
      remainingMinutes: number | null;
    }) => {
      const remainingDurationMs = estimateRemainingExportDurationMs({
        estimatedDurationMs: estimatedMinutes === null ? null : toMilliseconds({ minutes: estimatedMinutes }),
        doneFraction,
        elapsedDurationMs: toMilliseconds({ seconds: elapsedSeconds }),
      });
      expect(remainingDurationMs).toBe(
        remainingMinutes === null ? null : toMilliseconds({ minutes: remainingMinutes }),
      );
    },
  );
});
