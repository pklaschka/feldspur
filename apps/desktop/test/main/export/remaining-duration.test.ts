/**
 * The remaining time of an export over its whole course (`apps/desktop/src/main/export/export-progress.ts` with
 * `export-workload.ts`, `remaining-duration.ts` and the rendering work from `packages/media`), replayed from an export
 * of a whole field day.
 */
import { SECOND_DURATION_MS, toMilliseconds } from "@feldspur/core/time";
import type { MontageFormat } from "@feldspur/media";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createRenderWorkProgress } from "../../../../../packages/media/src/montage/montage-render-work.ts";
import type { MontageShot } from "../../../../../packages/media/src/montage/montage-shots.ts";

const learned = vi.hoisted(() => ({ renderDurationMs: null as number | null }));
const FORMAT: MontageFormat = { height: 360, fps: 10, quality: "small" };
const SEGMENT_SECONDS = 50;

/**
 * The export of 24.12.2026 (631 segments in 8:44:37 of montage), in stretches between the positions read out in a user test. How
 * many segments of a stretch show video is worked out from how long it took; that a day begins with an hour without
 * video is what made the first remaining time (2 minutes instead of 7) far too low.
 */
const FIELD_DAY_STRETCHES = [
  { segmentCount: 81, videoSegmentCount: 0, durationSeconds: 29 },
  { segmentCount: 149, videoSegmentCount: 0, durationSeconds: 46 },
  { segmentCount: 142, videoSegmentCount: 123, durationSeconds: 313 },
  { segmentCount: 77, videoSegmentCount: 3, durationSeconds: 29 },
  { segmentCount: 23, videoSegmentCount: 10, durationSeconds: 30 },
  { segmentCount: 42, videoSegmentCount: 5, durationSeconds: 23 },
  { segmentCount: 66, videoSegmentCount: 0, durationSeconds: 15 },
  { segmentCount: 17, videoSegmentCount: 7, durationSeconds: 21 },
  { segmentCount: 7, videoSegmentCount: 7, durationSeconds: 21 },
  { segmentCount: 27, videoSegmentCount: 0, durationSeconds: 8 },
] as const;
const WHOLE_DURATION_SECONDS = 535;
/** A minute without video took this long, one with video the rest of its stretch. */
const STILL_SEGMENT_SECONDS = 0.3;

vi.mock("electron", () => ({ app: { getPath: () => "" } }));
vi.mock("../../../src/main/export/estimates/export-duration.ts", () => ({
  estimateMontageRenderDurationMs: () => learned.renderDurationMs,
}));
const { createExportProgress, WHOLE_EXPORT_RUN } = await import("../../../src/main/export/export-progress.ts");
const { createRemainingDurationCountdown } = await import("../../../src/main/export/estimates/remaining-duration.ts");

beforeEach(() => void vi.useFakeTimers({ now: 1_000_000 }));
afterEach(() => {
  vi.useRealTimers();
  learned.renderDurationMs = null;
});

describe("the remaining time over the export of a whole field day", () => {
  it.each`
    situation                              | learnedMinutes | lowestFactor | highestFactor
    ${"the first export on this computer"} | ${null}        | ${0.75}      | ${1.5}
    ${"learned well"}                      | ${9}           | ${0.75}      | ${1.4}
    ${"learned half of what it takes"}     | ${4.5}         | ${0.4}       | ${1.4}
    ${"learned twice what it takes"}       | ${18}          | ${0.75}      | ${2.3}
  `("stays near the time that really remains: $situation", ({ learnedMinutes, lowestFactor, highestFactor }) => {
    learned.renderDurationMs = learnedMinutes === null ? null : toMilliseconds({ seconds: learnedMinutes * 60 });
    const shown = replayFieldDay().filter(({ shownSeconds }) => shownSeconds !== null);
    // Then: until the last minute, where a few seconds more or less are fine
    for (const { shownSeconds, trueSeconds, elapsedSeconds } of shown.filter(({ trueSeconds }) => trueSeconds > 60)) {
      expect(shownSeconds! / trueSeconds, `after ${elapsedSeconds} s`).toBeGreaterThan(lowestFactor);
      expect(shownSeconds! / trueSeconds, `after ${elapsedSeconds} s`).toBeLessThan(highestFactor);
    }
    for (const { shownSeconds, trueSeconds } of shown.filter(({ trueSeconds }) => trueSeconds <= 60))
      expect(Math.abs(shownSeconds! - trueSeconds)).toBeLessThan(20);
  });

  it("says nothing while only the hour without video is through", () => {
    const shown = replayFieldDay();
    expect(
      shown.filter(({ elapsedSeconds }) => elapsedSeconds < 75).every(({ shownSeconds }) => shownSeconds === null),
    ).toBe(true);
    // Then: soon after the first segments with video it says something
    expect(shown.find(({ shownSeconds }) => shownSeconds !== null)!.elapsedSeconds).toBeLessThan(120);
  });

  it("hardly ever goes up again", () => {
    const shownSeconds = replayFieldDay().flatMap((moment) => moment.shownSeconds ?? []);
    const risenSeconds = shownSeconds
      .slice(1)
      .reduce((riseSum, seconds, index) => riseSum + Math.max(0, seconds - shownSeconds[index]!), 0);
    expect(risenSeconds).toBeLessThan(15);
  });
});

describe("the shown remaining time", () => {
  it("counts down with the clock and ignores an estimate that wavers a little", () => {
    const countDown = createRemainingDurationCountdown();
    expect(countDown(100_000, 0)).toBe(100_000);
    // When: the estimate goes up a bit instead of down
    expect(countDown(110_000, 1000)).toBe(99_000);
    // When: it stays clearly above, then the shown time drifts up to it
    const risen = countDown(200_000, 2000)!;
    expect(risen).toBeGreaterThan(98_000);
    expect(risen).toBeLessThan(115_000);
  });

  it("drifts down to a smaller estimate and never falls below zero", () => {
    const countDown = createRemainingDurationCountdown();
    countDown(100_000, 0);
    const lowered = countDown(20_000, 8000)!;
    expect(lowered).toBeGreaterThan(20_000);
    expect(lowered).toBeLessThan(60_000);
    expect(countDown(0, 500_000)).toBe(0);
  });

  it("vanishes while the estimate is unknown and begins anew with the next one", () => {
    const countDown = createRemainingDurationCountdown();
    countDown(100_000, 0);
    expect(countDown(null, 1000)).toBeNull();
    expect(countDown(300_000, 2000)).toBe(300_000);
  });
});

/** Exports the day and returns what is shown after each segment, with the time that then really remains. */
function replayFieldDay(): { elapsedSeconds: number; shownSeconds: number | null; trueSeconds: number }[] {
  const segments = getFieldDaySegments();
  const renderWorkProgress = createRenderWorkProgress(
    segments.map(({ segment }) => segment),
    FORMAT.fps,
  );
  const changeExportRun = vi.fn();
  const progress = createExportProgress(
    { abortSignal: new AbortController().signal, changeExportRun },
    {
      checkedBytes: 0,
      copiedBytes: 0,
      imageCount: 0,
      montageVideo: { renderWorkMs: renderWorkProgress.getWorkMs().total, montageFormat: FORMAT },
    },
    WHOLE_EXPORT_RUN,
  );
  progress.reportStep("montageVideo", 0, renderWorkProgress.getWorkMs().total);
  const startedEpochMs = Date.now();
  const shown = segments.map(({ segment, durationMs }) => {
    vi.advanceTimersByTime(durationMs);
    renderWorkProgress.noteFinished(segment, durationMs);
    const { done, total } = renderWorkProgress.getWorkMs();
    progress.reportStep("montageVideo", done, total);
    const elapsedSeconds = (Date.now() - startedEpochMs) / SECOND_DURATION_MS;
    const { remainingDurationMs } = changeExportRun.mock.lastCall![0];
    return {
      elapsedSeconds,
      shownSeconds: remainingDurationMs === null ? null : remainingDurationMs / SECOND_DURATION_MS,
      trueSeconds: WHOLE_DURATION_SECONDS - elapsedSeconds,
    };
  });
  progress.stop();
  return shown;
}

/** The segments of the day in order, each with the time it took. */
function getFieldDaySegments(): { segment: MontageShot; durationMs: number }[] {
  return FIELD_DAY_STRETCHES.flatMap(({ segmentCount, videoSegmentCount, durationSeconds }) => {
    const stillCount = segmentCount - videoSegmentCount;
    const stillSeconds = videoSegmentCount === 0 ? durationSeconds / segmentCount : STILL_SEGMENT_SECONDS;
    const videoSeconds = (durationSeconds - stillCount * stillSeconds) / Math.max(1, videoSegmentCount);
    return Array.from({ length: segmentCount }, (_, segmentIndex) => {
      // The segments with video are spread evenly over the stretch.
      const countVideosUpTo = (index: number) => Math.floor((index * videoSegmentCount) / segmentCount);
      const hasVideo = countVideosUpTo(segmentIndex + 1) > countVideosUpTo(segmentIndex);
      const segment = {
        startFrame: 0,
        endFrame: SEGMENT_SECONDS * FORMAT.fps,
        videos: hasVideo ? [{}] : [],
      } as unknown as MontageShot;
      return { segment, durationMs: (hasVideo ? videoSeconds : stillSeconds) * SECOND_DURATION_MS };
    });
  });
}
