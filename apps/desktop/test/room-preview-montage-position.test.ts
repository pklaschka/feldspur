/**
 * The place in the room “Vorschau” as a session time (`rooms/preview/montagePosition.ts`,
 * `rememberedPreviewView.ts`): a position of the montage and the session time it shows, for the montage in real time
 * and for the one that skips the gaps between episodes.
 */
import { toMilliseconds, toPlainDateTimeMs, type PlainDateTimeMs } from "@feldspur/core/time";
import { describe, expect, it } from "vite-plus/test";
import {
  getMontageMsAtPlainDateTimeMs,
  getPlainDateTimeMsAtMontageMs,
} from "../src/renderer/rooms/preview/montagePosition.ts";
import {
  getViewAtPlainDateTimeMs,
  toRememberedPreviewView,
  toViewerViewState,
} from "../src/renderer/rooms/preview/rememberedPreviewView.ts";
import type { MontagePreview, MontagePreviewShot } from "../src/shared/api.ts";

const getSessionTime = (plainTimeString: string): PlainDateTimeMs =>
  toPlainDateTimeMs(Temporal.PlainDateTime.from(`2026-09-14T${plainTimeString}`));
const MINUTE_DURATION_MS = toMilliseconds({ minutes: 1 });
const CARD_DURATION_MS = toMilliseconds({ seconds: 3 });
const TWO_SECONDS_DURATION_MS = toMilliseconds({ seconds: 2 });
const FIVE_SECONDS_DURATION_MS = toMilliseconds({ seconds: 5 });

/** A shot of the montage that starts at `startPlainTimeString` of the session and lasts `durationMs` in the montage. */
function createMontagePreviewShot(
  kind: MontagePreviewShot["kind"],
  fromMontageMs: number,
  durationMs: number,
  startPlainTimeString: string,
): MontagePreviewShot {
  return {
    kind,
    fromMontageMs,
    toMontageMs: fromMontageMs + durationMs,
    startPlainDateTimeMs: getSessionTime(startPlainTimeString),
    title: "",
    body: "",
    videos: [],
    audios: [],
  };
}

const createMontagePreview = (shots: MontagePreviewShot[]): MontagePreview => ({
  durationMs: shots.at(-1)?.toMontageMs ?? 0,
  format: { height: 720, fps: 25 },
  header: {} as MontagePreview["header"],
  shots,
});

/** Episode 1 from 10:00 to 10:10, a gap until 10:30, episode 2 until 10:40: everything runs as long as it lasted. */
const REAL_TIME_MONTAGE = createMontagePreview([
  createMontagePreviewShot("episode", 0, 10 * MINUTE_DURATION_MS, "10:00:00"),
  createMontagePreviewShot("gap", 10 * MINUTE_DURATION_MS, 20 * MINUTE_DURATION_MS, "10:10:00"),
  createMontagePreviewShot("episode", 30 * MINUTE_DURATION_MS, 10 * MINUTE_DURATION_MS, "10:30:00"),
]);

/** The same session with the gap skipped: a card of three seconds stands for the twenty minutes. */
const MONTAGE_SKIPPING_GAPS = createMontagePreview([
  createMontagePreviewShot("episode", 0, 10 * MINUTE_DURATION_MS, "10:00:00"),
  createMontagePreviewShot("card", 10 * MINUTE_DURATION_MS, CARD_DURATION_MS, "10:10:00"),
  createMontagePreviewShot("episode", 10 * MINUTE_DURATION_MS + CARD_DURATION_MS, 10 * MINUTE_DURATION_MS, "10:30:00"),
]);

const EMPTY_MONTAGE = createMontagePreview([]);

const MONTAGES = { realTime: REAL_TIME_MONTAGE, skippingGaps: MONTAGE_SKIPPING_GAPS, empty: EMPTY_MONTAGE };

describe("the session time at a position of the montage", () => {
  it.each`
    montage           | montageMs                                            | plainTime     | case
    ${"realTime"}     | ${0}                                                 | ${"10:00:00"} | ${"the start"}
    ${"realTime"}     | ${4 * MINUTE_DURATION_MS}                            | ${"10:04:00"} | ${"inside the first episode"}
    ${"realTime"}     | ${15 * MINUTE_DURATION_MS}                           | ${"10:15:00"} | ${"inside a gap that plays in real time"}
    ${"realTime"}     | ${-FIVE_SECONDS_DURATION_MS}                         | ${"10:00:00"} | ${"before the start"}
    ${"realTime"}     | ${90 * MINUTE_DURATION_MS}                           | ${"10:40:00"} | ${"after the end"}
    ${"skippingGaps"} | ${10 * MINUTE_DURATION_MS + TWO_SECONDS_DURATION_MS} | ${"10:10:00"} | ${"inside a card: the start of the gap"}
    ${"skippingGaps"} | ${11 * MINUTE_DURATION_MS + CARD_DURATION_MS}        | ${"10:31:00"} | ${"inside the episode after a card"}
  `("is $plainTime $case", ({ montage, montageMs, plainTime }) => {
    expect(getPlainDateTimeMsAtMontageMs(MONTAGES[montage as keyof typeof MONTAGES], montageMs)).toBe(
      getSessionTime(plainTime),
    );
  });

  it("is unknown in a montage without shots", () => {
    expect(getPlainDateTimeMsAtMontageMs(EMPTY_MONTAGE, 0)).toBeNull();
  });
});

describe("the position of the montage at a session time", () => {
  it.each`
    montage           | plainTime     | montageMs                                     | case
    ${"realTime"}     | ${"10:04:00"} | ${4 * MINUTE_DURATION_MS}                     | ${"inside the first episode"}
    ${"realTime"}     | ${"10:15:00"} | ${15 * MINUTE_DURATION_MS}                    | ${"inside a gap that plays in real time"}
    ${"realTime"}     | ${"09:00:00"} | ${0}                                          | ${"before the start: the start"}
    ${"realTime"}     | ${"12:00:00"} | ${40 * MINUTE_DURATION_MS}                    | ${"after the end: the end"}
    ${"skippingGaps"} | ${"10:15:00"} | ${10 * MINUTE_DURATION_MS}                    | ${"inside a skipped gap: the start of its card"}
    ${"skippingGaps"} | ${"10:31:00"} | ${11 * MINUTE_DURATION_MS + CARD_DURATION_MS} | ${"inside the episode after a card"}
    ${"skippingGaps"} | ${"09:00:00"} | ${0}                                          | ${"before the start: the start"}
    ${"empty"}        | ${"10:00:00"} | ${0}                                          | ${"without shots: 0"}
  `("at $plainTime is $montageMs ms $case", ({ montage, plainTime, montageMs }) => {
    expect(getMontageMsAtPlainDateTimeMs(MONTAGES[montage as keyof typeof MONTAGES], getSessionTime(plainTime))).toBe(
      montageMs,
    );
  });

  it.each`
    montage
    ${"realTime"}
    ${"skippingGaps"}
  `("leads back to the same session time ($montage)", ({ montage }) => {
    const montagePreview = MONTAGES[montage as keyof typeof MONTAGES];
    for (const plainTime of ["10:00:00", "10:07:30", "10:30:00", "10:39:59"]) {
      const montageMs = getMontageMsAtPlainDateTimeMs(montagePreview, getSessionTime(plainTime));
      expect(getPlainDateTimeMsAtMontageMs(montagePreview, montageMs)).toBe(getSessionTime(plainTime));
    }
  });
});

describe("what was last seen in the room “Vorschau”", () => {
  it("is remembered as session times and found again in the montage that skips the gaps", () => {
    // Given: the viewer reports 10:34 of the montage in real time, with the line of 10:32 at the top
    const viewerViewState = {
      positionSeconds: 34 * 60,
      isFollowing: false,
      topLine: { positionSeconds: 32 * 60, offsetFromTopPx: 12 },
    };
    // When: the room remembers it
    const rememberedPreviewView = toRememberedPreviewView(REAL_TIME_MONTAGE, viewerViewState);
    // Then: it holds session times
    expect(rememberedPreviewView).toEqual({
      positionPlainDateTimeMs: getSessionTime("10:34:00"),
      isFollowing: false,
      topLine: { plainDateTimeMs: getSessionTime("10:32:00"), offsetFromTopPx: 12 },
    });
    // And: in the montage that skips the gap the same moments lie twenty minutes less three seconds earlier
    expect(toViewerViewState(MONTAGE_SKIPPING_GAPS, rememberedPreviewView!)).toEqual({
      positionSeconds: 14 * 60 + 3,
      isFollowing: false,
      topLine: { positionSeconds: 12 * 60 + 3, offsetFromTopPx: 12 },
    });
  });

  it("is nothing to remember for a montage without shots", () => {
    expect(toRememberedPreviewView(EMPTY_MONTAGE, { positionSeconds: 0, isFollowing: true, topLine: null })).toBeNull();
  });

  it("at a session time someone was led to follows along and names no line at the top", () => {
    expect(getViewAtPlainDateTimeMs(getSessionTime("10:41:07"))).toEqual({
      positionPlainDateTimeMs: getSessionTime("10:41:07"),
      isFollowing: true,
      topLine: null,
    });
  });
});
