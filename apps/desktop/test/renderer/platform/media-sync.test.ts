/**
 * Keeping recordings in step (`apps/desktop/src/renderer/sound`): how the tempo corrects a drift, when a
 * sound is cued and starts, the start of several together, and which of them leads.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { MockMedium, type MockMediumOptions } from "../../mock-medium.ts";
import { CuedMedia, StartLatency } from "../../../src/renderer/sound/cuedMedia.ts";
import { getCorrectedPlaybackRate, SOUND_CORRECTION } from "../../../src/renderer/sound/driftCorrection.ts";
import { JointStart } from "../../../src/renderer/sound/jointStart.ts";
import { LeadingMedia } from "../../../src/renderer/sound/leadingMedia.ts";
import { seekMediaElement } from "../../../src/renderer/sound/seekMediaElement.ts";

/** A frame at 60 pictures per second, rounded. */
const FRAME_DURATION_MS = 16;

beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] }));
afterEach(() => void vi.useRealTimers());

describe("the tempo that corrects a drift", () => {
  it.each`
    driftSeconds | chosenPlaybackRate | currentPlaybackRate | playbackRate | case
    ${0}         | ${1}               | ${1}                | ${1}         | ${"in step: the chosen tempo"}
    ${0.006}     | ${1}               | ${1}                | ${1}         | ${"a little ahead: left alone"}
    ${0.006}     | ${1}               | ${0.98}             | ${0.99}      | ${"a little ahead and being corrected: goes on until it is in step"}
    ${0.002}     | ${1}               | ${0.98}             | ${1}         | ${"corrected: back to the chosen tempo"}
    ${-0.02}     | ${1}               | ${1}                | ${1.02}      | ${"behind: faster"}
    ${0.02}      | ${1}               | ${1}                | ${0.98}      | ${"ahead: slower"}
    ${-0.4}      | ${1}               | ${1}                | ${1.05}      | ${"far behind: at most five percent faster"}
    ${-0.04}     | ${2}               | ${2}                | ${2.04}      | ${"at double tempo: half the drift is heard, and the correction is a share of that tempo"}
    ${0}         | ${1.5}             | ${1}                | ${1.5}       | ${"a newly chosen tempo is taken over"}
  `("$case", ({ driftSeconds, chosenPlaybackRate, currentPlaybackRate, playbackRate }) => {
    const runningMediaPosition = { driftSeconds, chosenPlaybackRate, currentPlaybackRate } as Parameters<
      typeof getCorrectedPlaybackRate
    >[0];
    expect(getCorrectedPlaybackRate(runningMediaPosition, SOUND_CORRECTION)).toBeCloseTo(playbackRate as number, 6);
  });
});

describe("seeking", () => {
  it("goes exactly to the point asked for while no other seek is under way", () => {
    const medium = new MockMedium();
    seekMediaElement(medium, 12);
    seekMediaElement(medium, 12);
    expect(medium.currentTime).toBe(12);
  });

  it("never sends an element back to the very point it is on its way to, which Chromium can lose", () => {
    // Given: a file so slow that every seek overlaps the one before
    const medium = new MockMedium({ loadDurationMs: 1000 });
    // When: F9 and F8 in turn
    const reachedSeconds = [12, 7, 12, 7, 12, 7].map((mediaSeconds) => {
      seekMediaElement(medium, mediaSeconds);
      return medium.currentTime;
    });
    // Then: every seek has a point of its own, at most a millisecond beside the one asked for
    expect(new Set(reachedSeconds).size).toBe(reachedSeconds.length);
    expect(reachedSeconds.map((seconds) => Math.round(seconds * 100) / 100)).toEqual([12, 7, 12, 7, 12, 7]);
  });
});

describe("a cued sound", () => {
  it("starts on time when the playhead reaches it, earlier by what a start takes", () => {
    // Given: a sound whose start takes 80 ms, waiting at the beginning of its file, one second ahead of the playhead
    const { medium, cuedMedia } = createCuedMedium({ startLatencyMs: 80 });
    cuedMedia.cueAt(0, 0);
    // When: the playhead runs for two seconds
    runFor(2000, (passedMs) => cuedMedia.update(getTarget(passedMs / 1000 - 1)), [medium]);
    // Then: it was started once and is in step
    expect(medium.playCount).toBe(1);
    expect(medium.currentTime).toBeCloseTo(1, 1);
    // When: it is cued again and the playhead comes from one second before
    cuedMedia.cueAt(0, performance.now());
    medium.playCount = 0;
    const startsAtMs = performance.now() + 1000;
    runFor(1100, () => cuedMedia.update(getTarget((performance.now() - startsAtMs) / 1000)), [medium]);
    // Then: the measured latency brings it in within a frame
    expect(Math.abs(medium.currentTime - (performance.now() - startsAtMs) / 1000)).toBeLessThan(0.02);
  });

  it("is brought back in step by its tempo, without a jump", () => {
    // Given: a running sound that falls 30 ms behind
    const { medium, cuedMedia } = createRunningMedium();
    const { jumpCount } = medium;
    medium.shiftBy(-0.03);
    const startedAtMonotonicMs = performance.now();
    const startSeconds = medium.currentTime + 0.03;
    const getWantedSeconds = () => startSeconds + (performance.now() - startedAtMonotonicMs) / 1000;
    // When: a few frames pass
    runFor(100, () => cuedMedia.update(getTarget(getWantedSeconds())), [medium]);
    // Then: it runs a little faster
    expect(medium.playbackRate).toBeGreaterThan(1);
    expect(medium.playbackRate).toBeLessThanOrEqual(1.05);
    // When: three seconds have passed
    runFor(3000, () => cuedMedia.update(getTarget(getWantedSeconds())), [medium]);
    // Then: it is in step at the chosen tempo and never jumped
    expect(Math.abs(medium.currentTime - getWantedSeconds())).toBeLessThan(0.005);
    expect(medium).toMatchObject({ playbackRate: 1, jumpCount });
  });

  it("does not fall back further when the correction of its tempo begins", () => {
    // Given: a running sound that is 10 ms behind
    const { medium, cuedMedia } = createRunningMedium();
    const mediaSeconds = medium.currentTime + 0.01;
    // When
    cuedMedia.update(getTarget(mediaSeconds));
    // Then: its pitch goes with the tempo, because preserving it would cost 20 ms
    expect(medium).toMatchObject({ playbackRate: 1.01, preservesPitch: false });
    expect(medium.currentTime).toBeCloseTo(mediaSeconds - 0.01, 6);
  });

  it("keeps its pitch when it is corrected at a chosen tempo other than real time", () => {
    const { medium, cuedMedia } = createCuedMedium();
    cuedMedia.cueAt(5, 0);
    cuedMedia.start(1.5);
    medium.pass(1000);
    cuedMedia.update({ ...getTarget(medium.currentTime + 0.03), playbackRate: 1.5 });
    expect(medium.playbackRate).toBeGreaterThan(1.5);
    expect(medium.preservesPitch).toBe(true);
  });

  it("starts on time although the sound before it had to wait for its file", () => {
    // Given: a first sound whose start took 300 ms, because its file was not loaded yet
    const startLatency = new StartLatency(0);
    const first = new MockMedium({ loadDurationMs: 300 });
    const firstCuedMedia = new CuedMedia(first, startLatency);
    firstCuedMedia.cueAt(5, 0);
    firstCuedMedia.start(1);
    runFor(400, () => firstCuedMedia.updateStartStatus(performance.now()), [first]);
    // And: a second one that is due in half a second
    const second = new MockMedium();
    const secondCuedMedia = new CuedMedia(second, startLatency);
    secondCuedMedia.cueAt(0, performance.now());
    const { jumpCount } = second;
    const dueAtMs = performance.now() + 500;
    // When
    runFor(1000, () => secondCuedMedia.update(getTarget((performance.now() - dueAtMs) / 1000)), [second]);
    // Then: it was started once, on time
    expect(second).toMatchObject({ playCount: 1, jumpCount });
    expect(Math.abs(second.currentTime - 0.5)).toBeLessThan(0.02);
  });

  it.each`
    case                                   | startLatencyMs | stallDurationMs
    ${"was started 80 ms too early"}       | ${0}           | ${0}
    ${"counts as not loaded for a moment"} | ${80}          | ${60}
  `("that $case as it begins gets in step by its tempo and never stops", (testCase) => {
    // Given: a sound that is due in half a second, started 80 ms before that
    const { startLatencyMs, stallDurationMs } = testCase as Record<string, number>;
    const medium = new MockMedium({ startLatencyMs: startLatencyMs! });
    const cuedMedia = new CuedMedia(medium, new StartLatency(0.08));
    cuedMedia.cueAt(0, 0);
    const { jumpCount } = medium;
    const dueAtMs = performance.now() + 500;
    const getWantedSeconds = () => (performance.now() - dueAtMs) / 1000;
    // When: it was just started, and three and a half seconds pass
    runFor(450, () => cuedMedia.update(getTarget(getWantedSeconds())), [medium]);
    medium.stall(stallDurationMs!);
    runFor(3500, () => cuedMedia.update(getTarget(getWantedSeconds())), [medium]);
    // Then
    expect(medium).toMatchObject({ playCount: 1, jumpCount });
    expect(Math.abs(medium.currentTime - getWantedSeconds())).toBeLessThan(0.01);
  });

  it("whose file stalls comes in again on time, a little later, once it can play on", () => {
    // Given: a running sound whose file takes 100 ms to load
    const { medium, cuedMedia } = createRunningMedium({ loadDurationMs: 100 });
    const startedAtMonotonicMs = performance.now();
    const startSeconds = medium.currentTime;
    const getWantedSeconds = () => startSeconds + (performance.now() - startedAtMonotonicMs) / 1000;
    const { jumpCount } = medium;
    // When: it stalls for 400 ms, and two seconds pass
    medium.stall(400);
    runFor(2000, () => cuedMedia.update(getTarget(getWantedSeconds())), [medium]);
    // Then: a single jump brought it back in step
    expect(medium.jumpCount).toBe(jumpCount + 1);
    expect(Math.abs(medium.currentTime - getWantedSeconds())).toBeLessThan(0.02);
  });

  it("is given more time to load where the last loading took long", () => {
    // Given: a file that takes 600 ms to load after every jump, and that the playhead has passed by then
    const { medium, cuedMedia } = createCuedMedium({ loadDurationMs: 600 });
    cuedMedia.cueAt(10, 0);
    // When
    runFor(4000, (passedMs) => cuedMedia.update(getTarget(10 + passedMs / 1000)), [medium]);
    // Then: the second attempt was enough
    expect(medium.jumpCount).toBe(2);
    expect(Math.abs(medium.currentTime - 14)).toBeLessThan(0.02);
  });

  it("stays silent after its file has ended or it was paused from outside", () => {
    // Given
    const { medium, cuedMedia } = createRunningMedium();
    const { playCount } = medium;
    // When
    medium.pause();
    runFor(1000, () => cuedMedia.update(getTarget(medium.currentTime)), [medium]);
    // Then
    expect(medium).toMatchObject({ paused: true, playCount });
  });

  it("that was stopped does not start any more, although its start was near", () => {
    // Given: the sound is due in 100 ms
    const { medium, cuedMedia } = createCuedMedium();
    cuedMedia.cueAt(0, 0);
    cuedMedia.update(getTarget(-0.1));
    // When
    cuedMedia.stop();
    vi.advanceTimersByTime(1000);
    // Then
    expect(medium.playCount).toBe(0);
  });
});

describe("the start of several sounds together", () => {
  it("waits until all can play, and lets the playhead run once they are heard", () => {
    // Given: a fast and a slow file
    const fast = createCuedMedium({ startLatencyMs: 40 });
    const slow = createCuedMedium({ loadDurationMs: 200, startLatencyMs: 40 });
    const media = [fast.medium, slow.medium];
    for (const { cuedMedia } of [fast, slow]) cuedMedia.cueAt(5, 0);
    const jointStart = new JointStart([fast.cuedMedia, slow.cuedMedia], 1, 0);
    // When: the slow one still loads, then neither plays
    const hasBegunEarly = runUntil(150, () => jointStart.update(performance.now()), media);
    expect(hasBegunEarly).toBe(false);
    expect(media.map((medium) => medium.playCount)).toEqual([0, 0]);
    // When: it is loaded
    const hasBegun = runUntil(300, () => jointStart.update(performance.now()), media);
    // Then: both run, and are at the same point
    expect(hasBegun).toBe(true);
    expect(media.map((medium) => medium.playCount)).toEqual([1, 1]);
    expect(fast.medium.currentTime).toBe(slow.medium.currentTime);
    expect(performance.now()).toBeLessThan(400);
  });

  it("lets one sound alone start at once, loaded or not", () => {
    const { medium, cuedMedia } = createCuedMedium({ loadDurationMs: 200 });
    cuedMedia.cueAt(5, 0);
    new JointStart([cuedMedia], 1, 0);
    expect(medium.playCount).toBe(1);
  });

  it("does not wait for a file that cannot be played, nor for one that is over", () => {
    // Given
    const playable = createCuedMedium();
    const broken = createCuedMedium({ loadDurationMs: 60_000 });
    broken.medium.error = { code: 4 } as MediaError;
    const tooShort = createCuedMedium({ durationSeconds: 3 });
    const cuedMedia = [playable, broken, tooShort].map((created) => created.cuedMedia);
    for (const media of cuedMedia) media.cueAt(5, 0);
    // When
    const jointStart = new JointStart(cuedMedia, 1, 0);
    const media = [playable.medium, broken.medium, tooShort.medium];
    const hasBegun = runUntil(100, () => jointStart.update(performance.now()), media);
    // Then
    expect(hasBegun).toBe(true);
    expect(media.map((medium) => medium.playCount)).toEqual([1, 0, 0]);
  });

  it("starts without a file that takes longer than half a second", () => {
    const loaded = createCuedMedium();
    const slow = createCuedMedium({ loadDurationMs: 60_000 });
    const media = [loaded.medium, slow.medium];
    for (const { cuedMedia } of [loaded, slow]) cuedMedia.cueAt(5, 0);
    const jointStart = new JointStart([loaded.cuedMedia, slow.cuedMedia], 1, 0);
    expect(runUntil(480, () => jointStart.update(performance.now()), media)).toBe(false);
    expect(runUntil(100, () => jointStart.update(performance.now()), media)).toBe(true);
    expect(media.map((medium) => medium.playCount)).toEqual([1, 0]);
  });

  it("waits for a sound that comes in shortly after until it is loaded, but does not start it", () => {
    // Given: a sound that could play at once, and an upcoming one that loads for 200 ms
    const starting = createCuedMedium();
    const upcoming = createCuedMedium({ loadDurationMs: 200 });
    const media = [starting.medium, upcoming.medium];
    for (const { cuedMedia } of [starting, upcoming]) cuedMedia.cueAt(5, 0);
    const jointStart = new JointStart([starting.cuedMedia], 1, 0, [upcoming.cuedMedia]);
    // When: it still loads
    expect(runUntil(150, () => jointStart.update(performance.now()), media)).toBe(false);
    expect(starting.medium.playCount).toBe(0);
    // When: it is loaded
    expect(runUntil(150, () => jointStart.update(performance.now()), media)).toBe(true);
    // Then
    expect(media.map((medium) => medium.playCount)).toEqual([1, 0]);
  });

  it("lets the playhead run at once where nothing sounds", () => {
    expect(new JointStart([], 1, 0).update(0)).toBe(true);
  });
});

describe("the sound that leads", () => {
  it("takes the playhead along when all sounds were held up alike, and none of them changes its tempo", () => {
    // Given: two sounds, both 30 ms behind the playhead
    const [first, second] = [createRunningMedium(), createRunningMedium()];
    const mediaSeconds = first.medium.currentTime + 0.03;
    // When
    const playheadCorrectionSeconds = new LeadingMedia().update(
      [first, second].map(({ cuedMedia }) => ({ cuedMedia, mediaSeconds })),
      1,
      performance.now(),
    );
    // Then
    expect(playheadCorrectionSeconds).toBeCloseTo(-0.003, 6);
    expect([first.medium.playbackRate, second.medium.playbackRate]).toEqual([1, 1]);
  });

  it("is not one that fell behind alone: the playhead stays with the others", () => {
    // Given: the first of two sounds is 200 ms behind
    const [first, second] = [createRunningMedium(), createRunningMedium()];
    const mediaSeconds = second.medium.currentTime;
    first.medium.shiftBy(-0.2);
    // When
    const playheadCorrectionSeconds = new LeadingMedia().update(
      [first, second].map(({ cuedMedia }) => ({ cuedMedia, mediaSeconds })),
      1,
      performance.now(),
    );
    // Then: the first waits ahead of the playhead to come in again
    expect(playheadCorrectionSeconds).toBe(0);
    expect(first.medium).toMatchObject({ paused: true });
    expect(first.medium.currentTime).toBeGreaterThan(mediaSeconds);
    expect(second.medium.paused).toBe(false);
  });

  it("does not take the playhead far away, as when its recording was moved on the time axis", () => {
    // Given: by the new place of its recording, the sound is ten seconds off
    const { medium, cuedMedia } = createRunningMedium();
    const mediaSeconds = medium.currentTime + 10;
    // When
    const playheadCorrectionSeconds = new LeadingMedia().update([{ cuedMedia, mediaSeconds }], 1, performance.now());
    // Then: the sound follows the playhead
    expect(playheadCorrectionSeconds).toBe(0);
    expect(medium.currentTime).toBeGreaterThan(mediaSeconds);
  });
});

/** A sound that has been heard for a second, at 6 s of its file. */
function createRunningMedium(options?: MockMediumOptions) {
  const { medium, cuedMedia } = createCuedMedium(options);
  cuedMedia.cueAt(5, performance.now());
  medium.pass(options?.loadDurationMs ?? 0);
  cuedMedia.start(1);
  medium.pass(1000);
  cuedMedia.updateStartStatus(performance.now());
  return { medium, cuedMedia };
}

function createCuedMedium(options?: MockMediumOptions) {
  const medium = new MockMedium(options);
  return { medium, cuedMedia: new CuedMedia(medium, new StartLatency()) };
}

/** Where the playhead has a sound at real time. */
function getTarget(mediaSeconds: number) {
  return { mediaSeconds, playbackRate: 1, nowMonotonicMs: performance.now() };
}

/** Lets the media play for a while and looks after them at every frame. */
function runFor(durationMs: number, lookAfterMedia: (passedMs: number) => void, media: readonly MockMedium[]): void {
  const startedAtMonotonicMs = performance.now();
  runUntil(
    durationMs,
    () => {
      lookAfterMedia(performance.now() - startedAtMonotonicMs);
      return false;
    },
    media,
  );
}

/** Lets the media play frame by frame until something holds. @returns Whether it did within the time. */
function runUntil(durationMs: number, isReached: () => boolean, media: readonly MockMedium[]): boolean {
  const endsAtMonotonicMs = performance.now() + durationMs;
  while (performance.now() < endsAtMonotonicMs) {
    // Millisecond by millisecond, so a sound that a timer starts between two frames sounds from there on.
    const stepsMs = Math.min(FRAME_DURATION_MS, endsAtMonotonicMs - performance.now());
    for (let passedMs = 0; passedMs < stepsMs; passedMs++) {
      vi.advanceTimersByTime(1);
      for (const medium of media) medium.pass(1);
    }
    if (isReached()) return true;
  }
  return false;
}
