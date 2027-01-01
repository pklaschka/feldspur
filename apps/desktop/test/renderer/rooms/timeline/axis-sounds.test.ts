/**
 * The sounds of the time axis (`apps/desktop/src/renderer/rooms/timeline/playback/axisSounds.ts`) over a stretch of playing:
 * two recordings that overlap and a third that begins later. The media elements are stand-ins that play by the test's
 * clock.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { AxisSounds } from "../../../../src/renderer/rooms/timeline/playback/axisSounds.ts";
import type { PlayableRecording } from "../../../../src/renderer/model/playback/playableRecordings.ts";
import { MockMedium } from "../../../mock-medium.ts";

const SESSION_START_PLAIN_DATE_TIME_MS = Date.UTC(2026, 8, 14, 10);
const FRAME_DURATION_MS = 16;

/** Runs from the start of the session for ten minutes. */
const RECORDER = createRecording("recorder", 0, 600);
/** Begins two seconds later. */
const CAMERA = createRecording("camera", 2, 600);
/** Begins after 20 seconds, for ten. */
const PHONE = createRecording("phone", 20, 30);
const RECORDINGS = [RECORDER, CAMERA, PHONE];

beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] }));
afterEach(() => void vi.useRealTimers());

describe("the sounds of the time axis", () => {
  it("begin together, and the playhead with them", () => {
    // Given: the playhead stands at 10 s
    const axis = createAxis();
    axis.startAt(10);
    // When: the first frames pass
    axis.playFor(200);
    // Then: each recording sounds from its place, and the playhead runs where they are
    expect(axis.getOffsetSeconds("recorder")).toBeCloseTo(0, 2);
    expect(axis.getOffsetSeconds("camera")).toBeCloseTo(0, 2);
    expect(axis.playheadSeconds).toBeGreaterThan(10);
  });

  it("let a recording come in right when the playhead reaches it, loaded before", () => {
    const axis = createAxis();
    axis.startAt(10);
    // When: four seconds pass, then the phone is not loaded yet
    axis.playFor(4000);
    expect(axis.media.has("phone")).toBe(false);
    // When: another three, then it waits at its beginning
    axis.playFor(3000);
    expect(axis.media.get("phone")).toMatchObject({ currentTime: 0, paused: true });
    // When: the playhead has reached it
    axis.playFor(4000);
    // Then: it is in step at once
    expect(axis.media.get("phone")).toMatchObject({ paused: false, playCount: 1 });
    expect(axis.getOffsetSeconds("phone")).toBeCloseTo(0, 2);
  });

  it("stay in step for a minute without a jump, also when one is held up a little", () => {
    const axis = createAxis();
    axis.startAt(10);
    axis.playFor(5000);
    const jumpCounts = [axis.media.get("recorder")!.jumpCount, axis.media.get("camera")!.jumpCount];
    // When
    axis.media.get("camera")!.shiftBy(-0.04);
    axis.playFor(60_000);
    // Then
    expect(axis.getOffsetSeconds("camera")).toBeCloseTo(0, 2);
    expect(["recorder", "camera"].map((sourceId) => axis.media.get(sourceId)!.jumpCount)).toEqual(jumpCounts);
  });

  it("let go of what the playhead has left, and of everything in the end", () => {
    const axis = createAxis();
    axis.startAt(25);
    axis.playFor(1000);
    const phone = axis.media.get("phone")!;
    expect(phone.paused).toBe(false);
    // When: the playhead leaves the phone's recording, then
    axis.playFor(6000);
    expect(phone).toMatchObject({ paused: true, hasFile: false });
    expect(axis.sounds.getSound("phone")).toBeUndefined();
    // When: the axis stops, then
    axis.sounds.stop();
    expect([...axis.media.values()].every((medium) => medium.paused && !medium.hasFile)).toBe(true);
    expect(axis.releasedSounds).toHaveLength(3);
  });

  it("are not heard any more when the axis stops during the warm-up", () => {
    // Given: files that still load
    const axis = createAxis(300);
    axis.startAt(10);
    axis.playFor(100);
    // When
    axis.sounds.stop();
    vi.advanceTimersByTime(2000);
    // Then
    expect([...axis.media.values()].every((medium) => medium.playCount === 0 && medium.paused)).toBe(true);
  });

  it("begin together again where someone moves the playhead while they play, with the same players", () => {
    const axis = createAxis();
    axis.startAt(10);
    axis.playFor(1000);
    const recorder = axis.media.get("recorder");
    // When
    axis.startAt(300);
    axis.playFor(500);
    // Then
    expect(axis.media.get("recorder")).toBe(recorder);
    expect(axis.getOffsetSeconds("recorder")).toBeCloseTo(0, 2);
    expect(axis.getOffsetSeconds("camera")).toBeCloseTo(0, 2);
    expect(axis.playheadSeconds).toBeGreaterThan(300);
  });
});

/** The recordings on an axis that plays by the test's clock; seconds count from the start of the session. */
function createAxis(loadDurationMs = 50) {
  const media = new Map<string, MockMedium>();
  const releasedSounds: MockMedium[] = [];
  const sounds = new AxisSounds<MockMedium>({
    createSound: ({ sourceId }) => {
      const medium = new MockMedium({ loadDurationMs, startLatencyMs: 30 });
      media.set(sourceId, medium);
      return medium;
    },
    onRelease: (medium) => releasedSounds.push(medium),
  });
  let positionPlainDateTimeMs = SESSION_START_PLAIN_DATE_TIME_MS;
  let isWarmingUp = false;
  const advanceFrame = () => {
    for (let passedMs = 0; passedMs < FRAME_DURATION_MS; passedMs++) {
      vi.advanceTimersByTime(1);
      for (const medium of media.values()) medium.pass(1);
    }
    if (isWarmingUp) {
      const startPlainDateTimeMs = sounds.updateWarmUp(positionPlainDateTimeMs, performance.now());
      if (startPlainDateTimeMs === null) return;
      isWarmingUp = false;
      positionPlainDateTimeMs = startPlainDateTimeMs;
    } else positionPlainDateTimeMs += FRAME_DURATION_MS;
    positionPlainDateTimeMs += sounds.update(RECORDINGS, positionPlainDateTimeMs, performance.now());
  };
  return {
    sounds,
    media,
    releasedSounds,
    get playheadSeconds() {
      return (positionPlainDateTimeMs - SESSION_START_PLAIN_DATE_TIME_MS) / 1000;
    },
    startAt: (seconds: number) => {
      positionPlainDateTimeMs = SESSION_START_PLAIN_DATE_TIME_MS + seconds * 1000;
      isWarmingUp = true;
      sounds.startAt(RECORDINGS, positionPlainDateTimeMs, performance.now());
    },
    playFor: (durationMs: number) => {
      for (let passedMs = 0; passedMs < durationMs; passedMs += FRAME_DURATION_MS) advanceFrame();
    },
    /** How far a recording is ahead of where the playhead has it. */
    getOffsetSeconds: (sourceId: string) => {
      const { startPlainDateTimeMs } = RECORDINGS.find((recording) => recording.sourceId === sourceId)!;
      return media.get(sourceId)!.currentTime - (positionPlainDateTimeMs - startPlainDateTimeMs) / 1000;
    },
  };
}

function createRecording(sourceId: string, startSeconds: number, endSeconds: number): PlayableRecording {
  return {
    sourceId,
    startPlainDateTimeMs: SESSION_START_PLAIN_DATE_TIME_MS + startSeconds * 1000,
    endPlainDateTimeMs: SESSION_START_PLAIN_DATE_TIME_MS + endSeconds * 1000,
    appliedVolume: null,
  };
}
