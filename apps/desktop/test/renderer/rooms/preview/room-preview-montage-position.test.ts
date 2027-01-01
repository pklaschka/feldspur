/**
 * The place in the room “Vorschau” as a session time (`rooms/preview/model/montagePosition.ts`,
 * `rememberedPreviewView.ts`): a position of the montage and the session time it shows, for the montage in real time
 * and for the one that skips the gaps between episodes.
 */
import { type PlainDateTimeMs, toMilliseconds, toPlainDateTimeMs } from "@feldspur/core/time";
import { describe, expect, it } from "vite-plus/test";
import {
  getMontageMsAtPlainDateTimeMs,
  getPlainDateTimeMsAtMontageMs,
} from "../../../../src/renderer/rooms/preview/model/montagePosition.ts";
import {
  getViewAtPlainDateTimeMs,
  toRememberedPreviewView,
  toViewerViewState,
} from "../../../../src/renderer/rooms/preview/model/rememberedPreviewView.ts";
import type { MontagePreview, MontagePreviewShot } from "../../../../src/shared/api/index.ts";

const MINUTE_DURATION_MS = toMilliseconds({ minutes: 1 });
const CARD_DURATION_MS = toMilliseconds({ seconds: 3 });
const TWO_SECONDS_DURATION_MS = toMilliseconds({ seconds: 2 });
const FIVE_SECONDS_DURATION_MS = toMilliseconds({ seconds: 5 });

/** Episode 1 from 10:00 to 10:10, a gap until 10:30, episode 2 until 10:40: everything runs as long as it lasted. */
const MONTAGE_IN_REAL_TIME = createMontagePreview([
  createMontagePreviewShot("episode", 0, 10 * MINUTE_DURATION_MS, "10:00:00"),
  createMontagePreviewShot("gap", 10 * MINUTE_DURATION_MS, 20 * MINUTE_DURATION_MS, "10:10:00"),
  createMontagePreviewShot("episode", 30 * MINUTE_DURATION_MS, 10 * MINUTE_DURATION_MS, "10:30:00"),
]);

/** The same session with the gap skipped: a card of three seconds stands for the twenty minutes. */
const MONTAGE_BY_EPISODES = createMontagePreview([
  createMontagePreviewShot("episode", 0, 10 * MINUTE_DURATION_MS, "10:00:00"),
  createMontagePreviewShot("card", 10 * MINUTE_DURATION_MS, CARD_DURATION_MS, "10:10:00"),
  createMontagePreviewShot("episode", 10 * MINUTE_DURATION_MS + CARD_DURATION_MS, 10 * MINUTE_DURATION_MS, "10:30:00"),
]);

const EMPTY_MONTAGE = createMontagePreview([]);

const MONTAGES = { realtime: MONTAGE_IN_REAL_TIME, episodes: MONTAGE_BY_EPISODES, empty: EMPTY_MONTAGE };

describe("the session time at a position of the montage", () => {
  it.each`
    montage       | montageMs                                            | plainTime     | case
    ${"realtime"} | ${0}                                                 | ${"10:00:00"} | ${"the start"}
    ${"realtime"} | ${4 * MINUTE_DURATION_MS}                            | ${"10:04:00"} | ${"inside the first episode"}
    ${"realtime"} | ${15 * MINUTE_DURATION_MS}                           | ${"10:15:00"} | ${"inside a gap that plays in real time"}
    ${"realtime"} | ${-FIVE_SECONDS_DURATION_MS}                         | ${"10:00:00"} | ${"before the start"}
    ${"realtime"} | ${90 * MINUTE_DURATION_MS}                           | ${"10:40:00"} | ${"after the end"}
    ${"episodes"} | ${10 * MINUTE_DURATION_MS + TWO_SECONDS_DURATION_MS} | ${"10:10:00"} | ${"inside a card: the start of the gap"}
    ${"episodes"} | ${11 * MINUTE_DURATION_MS + CARD_DURATION_MS}        | ${"10:31:00"} | ${"inside the episode after a card"}
  `("is $plainTime $case", ({ montage, montageMs, plainTime }) => {
    expect(getPlainDateTimeMsAtMontageMs(MONTAGES[montage as keyof typeof MONTAGES], montageMs)).toBe(
      getSessionTime(plainTime),
    );
  });

  it("is the start of the episode in the last half frame of the card before it", () => {
    const cardEndMontageMs = 10 * MINUTE_DURATION_MS + CARD_DURATION_MS;
    expect(getPlainDateTimeMsAtMontageMs(MONTAGE_BY_EPISODES, cardEndMontageMs - 20)).toBe(getSessionTime("10:30:00"));
    expect(getPlainDateTimeMsAtMontageMs(MONTAGE_BY_EPISODES, cardEndMontageMs - 21)).toBe(getSessionTime("10:10:00"));
  });

  it("is unknown in a montage without shots", () => {
    expect(getPlainDateTimeMsAtMontageMs(EMPTY_MONTAGE, 0)).toBeNull();
  });
});

describe("the position of the montage at a session time", () => {
  it.each`
    montage       | plainTime     | montageMs                                     | case
    ${"realtime"} | ${"10:04:00"} | ${4 * MINUTE_DURATION_MS}                     | ${"inside the first episode"}
    ${"realtime"} | ${"10:15:00"} | ${15 * MINUTE_DURATION_MS}                    | ${"inside a gap that plays in real time"}
    ${"realtime"} | ${"09:00:00"} | ${0}                                          | ${"before the start: the start"}
    ${"realtime"} | ${"12:00:00"} | ${40 * MINUTE_DURATION_MS}                    | ${"after the end: the end"}
    ${"episodes"} | ${"10:15:00"} | ${10 * MINUTE_DURATION_MS}                    | ${"inside a skipped gap: the start of its card"}
    ${"episodes"} | ${"10:31:00"} | ${11 * MINUTE_DURATION_MS + CARD_DURATION_MS} | ${"inside the episode after a card"}
    ${"episodes"} | ${"09:00:00"} | ${0}                                          | ${"before the start: the start"}
    ${"empty"}    | ${"10:00:00"} | ${0}                                          | ${"without shots: 0"}
  `("at $plainTime is $montageMs ms $case", ({ montage, plainTime, montageMs }) => {
    expect(getMontageMsAtPlainDateTimeMs(MONTAGES[montage as keyof typeof MONTAGES], getSessionTime(plainTime))).toBe(
      montageMs,
    );
  });

  it.each`
    montage
    ${"realtime"}
    ${"episodes"}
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
      currentSessionTranscriptEntryIndex: 1,
      searchText: "tomaten",
      visibleTimelineRange: { fromSeconds: 30 * 60, toSeconds: 36 * 60 },
    };
    const lineOrigin = {
      kind: "line",
      id: "a1",
      atMediaMs: 5000,
      plainDateTimeMs: getSessionTime("10:33:00"),
    } as const;
    const otherLineOrigin = { ...lineOrigin, atMediaMs: 9000 };
    // When: the room remembers it
    const rememberedPreviewView = toRememberedPreviewView(
      { montagePreview: MONTAGE_IN_REAL_TIME, sessionTranscriptEntryOrigins: [otherLineOrigin, lineOrigin] },
      viewerViewState,
    );
    // Then: it holds session times
    expect(rememberedPreviewView).toEqual({
      positionPlainDateTimeMs: getSessionTime("10:34:00"),
      isFollowing: false,
      topLine: { plainDateTimeMs: getSessionTime("10:32:00"), offsetFromTopPx: 12 },
      currentSessionTranscriptEntryOrigin: lineOrigin,
      searchText: "tomaten",
      visibleTimelineRange: {
        startPlainDateTimeMs: getSessionTime("10:30:00"),
        endPlainDateTimeMs: getSessionTime("10:36:00"),
      },
    });
    // And: in the montage that skips the gap, whose transcript has cards without an origin, the same line is found;
    // the same moments lie twenty minutes less three seconds earlier
    expect(
      toViewerViewState(
        {
          montagePreview: MONTAGE_BY_EPISODES,
          sessionTranscriptEntryOrigins: [null, otherLineOrigin, null, { ...lineOrigin, plainDateTimeMs: 0 }],
        },
        rememberedPreviewView!,
      ),
    ).toEqual({
      positionSeconds: 14 * 60 + 3,
      isFollowing: false,
      topLine: { positionSeconds: 12 * 60 + 3, offsetFromTopPx: 12 },
      currentSessionTranscriptEntryIndex: 3,
      searchText: "tomaten",
      visibleTimelineRange: { fromSeconds: 10 * 60 + 3, toSeconds: 16 * 60 + 3 },
    });
  });

  it("is nothing to remember for a montage without shots", () => {
    expect(
      toRememberedPreviewView(
        { montagePreview: EMPTY_MONTAGE, sessionTranscriptEntryOrigins: [] },
        {
          positionSeconds: 0,
          isFollowing: true,
          topLine: null,
          currentSessionTranscriptEntryIndex: null,
          searchText: "",
          visibleTimelineRange: null,
        },
      ),
    ).toBeNull();
  });

  it("at a session time someone was led to follows along and names no line at the top", () => {
    expect(getViewAtPlainDateTimeMs(getSessionTime("10:41:07"), null)).toEqual({
      positionPlainDateTimeMs: getSessionTime("10:41:07"),
      isFollowing: true,
      topLine: null,
      currentSessionTranscriptEntryOrigin: null,
      searchText: "",
      visibleTimelineRange: null,
    });
  });

  it("at a session time someone was led to names the line that begins there as the current one", () => {
    const plainDateTimeMs = getSessionTime("10:33:00");
    const lineOrigin = { kind: "line", id: "a1", atMediaMs: 5000, plainDateTimeMs } as const;
    const photoOrigin = { kind: "source", id: "f1", isPhoto: true, plainDateTimeMs } as const;
    const episodeOrigin = {
      kind: "episode",
      episodeNumber: 2,
      plainDateTimeMs,
      endPlainDateTimeMs: getSessionTime("10:40:00"),
    } as const;
    const getCurrentIndex = (
      sessionTranscriptEntryOrigins: Parameters<typeof toViewerViewState>[0]["sessionTranscriptEntryOrigins"],
    ) =>
      toViewerViewState(
        { montagePreview: MONTAGE_IN_REAL_TIME, sessionTranscriptEntryOrigins },
        getViewAtPlainDateTimeMs(plainDateTimeMs, null),
      ).currentSessionTranscriptEntryIndex;
    expect(getCurrentIndex([null, lineOrigin, photoOrigin, episodeOrigin])).toBe(2);
    expect(getCurrentIndex([null, { ...lineOrigin, plainDateTimeMs: plainDateTimeMs - 1 }, episodeOrigin])).toBeNull();
  });

  it("at a session time someone was led to keeps the search and the section of the time line", () => {
    const visibleTimelineRange = {
      startPlainDateTimeMs: getSessionTime("10:30:00"),
      endPlainDateTimeMs: getSessionTime("10:36:00"),
    };
    const viewBefore = {
      ...getViewAtPlainDateTimeMs(getSessionTime("10:34:00"), null),
      searchText: "tomaten",
      visibleTimelineRange,
    };
    expect(getViewAtPlainDateTimeMs(getSessionTime("10:41:07"), viewBefore)).toMatchObject({
      positionPlainDateTimeMs: getSessionTime("10:41:07"),
      searchText: "tomaten",
      visibleTimelineRange,
    });
  });
});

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

function getSessionTime(plainTimeString: string): PlainDateTimeMs {
  return toPlainDateTimeMs(Temporal.PlainDateTime.from(`2026-09-14T${plainTimeString}`));
}

function createMontagePreview(shots: MontagePreviewShot[]): MontagePreview {
  return {
    durationMs: shots.at(-1)?.toMontageMs ?? 0,
    format: { height: 720, fps: 25, quality: "balanced" },
    header: {} as MontagePreview["header"],
    isDateUnknown: false,
    shots,
  };
}
