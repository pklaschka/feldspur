/**
 * The short form of the lines of gaps and episodes in the app's preview (`src/viewer/short-line.ts`): which episode
 * ended and until when nothing follows. The lines of files are checked on a real session in `viewer.test.ts`.
 */
import { describe, expect, it } from "vite-plus/test";
import type { MontageSegment } from "@feldspur/core";
import { getShortLine } from "../src/viewer/short-line.ts";
import type {
  SessionTranscript,
  SessionTranscriptEntry,
} from "../src/session-transcript/session-transcript-model.shared.ts";

/** Lead-in, episode 1, gap, episode 2, tail; every gap is a card of three seconds. */
const SESSION_TRANSCRIPT = {
  plan: {
    segments: [
      createGapSegment(at(9, 57), at(10, 2), 0),
      createEpisodeSegment(1, at(10, 2), at(10, 58), 3000),
      createGapSegment(at(10, 58), at(11, 40), 3_363_000),
      createEpisodeSegment(2, at(11, 40), at(12, 31), 3_366_000),
      createGapSegment(at(12, 31), at(12, 32), 6_426_000),
    ],
  },
  timelineInput: { sources: [], devices: [] },
} as unknown as SessionTranscript;

describe("short lines of the app's preview", () => {
  it.each`
    montageMs    | title                                                 | position
    ${0}         | ${"Vorlauf bis 10:02\u00a0Uhr"}                       | ${"before the first episode"}
    ${3_363_000} | ${"Ende Episode 1 · Zwischenzeit bis 11:40\u00a0Uhr"} | ${"between two episodes"}
    ${6_426_000} | ${"Ende Episode 2 · Nachlauf bis 12:32\u00a0Uhr"}     | ${"after the last episode"}
  `("a gap $position reads “$title”", ({ montageMs, title }) => {
    expect(getShortLine(SESSION_TRANSCRIPT, createGapLine(montageMs as number), new Map())).toEqual({
      shortLabel: null,
      title,
      details: "Zwischentafel · 10:58:00–11:40:00\u00a0Uhr · 42:00 ohne Episode. A-01 lief weiter (Leerlauf)",
      body: "",
    });
  });

  it("a session without episodes says only until when the recording ran on idle", () => {
    expect(getShortLine(SESSION_TRANSCRIPT, createGapLine(3_363_000, "Leerlauf"), new Map())?.title).toBe(
      "Leerlauf bis 11:40\u00a0Uhr",
    );
  });

  it("an episode's band names its times to the minute, its sources are the details", () => {
    const episodeLine: SessionTranscriptEntry = {
      montageMs: 3000,
      kind: "episode",
      plainTimeString: "10:02:00",
      head: "Episode 1",
      body: "10:02:00–10:58:00, Quellen: A-01, V-02",
      images: [],
      origin: { kind: "episode", episodeNumber: 1, plainDateTimeMs: at(10, 2), endPlainDateTimeMs: at(10, 58) },
    };
    expect(getShortLine(SESSION_TRANSCRIPT, episodeLine, new Map())).toMatchObject({
      title: "10:02 – 10:58\u00a0Uhr",
      details: "10:02:00–10:58:00\u00a0Uhr, Quellen: A-01, V-02",
    });
  });

  it("the end of the montage says so once", () => {
    const endLine = { ...createGapLine(0, "Ende"), kind: "end", body: "Ende der Montage" } as SessionTranscriptEntry;
    expect(getShortLine(SESSION_TRANSCRIPT, endLine, new Map())).toMatchObject({
      shortLabel: null,
      title: "Ende der Montage",
    });
  });

  it("a sync signal stays in its full wording", () => {
    const syncLine = { ...createGapLine(0, "Sync-Signal"), kind: "sync" } as SessionTranscriptEntry;
    expect(getShortLine(SESSION_TRANSCRIPT, syncLine, new Map())).toBeNull();
  });

  it("a diary entry the app has no label for stays in its full wording", () => {
    const diaryEntryLine: SessionTranscriptEntry = {
      ...createGapLine(0, "Tagebuch T-01"),
      kind: "diary",
      origin: { kind: "diary", id: "diary-entry-1", plainDateTimeMs: at(10, 16) },
    };
    expect(getShortLine(SESSION_TRANSCRIPT, diaryEntryLine, new Map())).toBeNull();
    expect(
      getShortLine(SESSION_TRANSCRIPT, diaryEntryLine, new Map([["diary-entry-1", "T-01 · 1"]]))?.shortLabel,
    ).toEqual({
      text: "T-01 · 1",
      sourceKind: "diary",
    });
  });
});

/** 14.09.2026 at this time of day, as `PlainDateTimeMs`. */
function at(hours: number, minutes: number) {
  return Date.UTC(2026, 8, 14, hours, minutes);
}

function createEpisodeSegment(index: number, startMs: number, endMs: number, montageStartMs: number) {
  return {
    kind: "episode",
    episode: { index },
    startPlainDateTimeMs: startMs,
    endPlainDateTimeMs: endMs,
    montageStartMs,
    montageMs: endMs - startMs,
  } as MontageSegment;
}

function createGapSegment(startMs: number, endMs: number, montageStartMs: number) {
  return {
    kind: "card",
    startPlainDateTimeMs: startMs,
    endPlainDateTimeMs: endMs,
    montageStartMs,
    montageMs: 3000,
  } as MontageSegment;
}

function createGapLine(montageMs: number, head = "Zwischentafel"): SessionTranscriptEntry {
  return {
    montageMs,
    kind: "card",
    plainTimeString: "10:58:00–11:40:00",
    head,
    body: "42:00 ohne Episode. A-01 lief weiter (Leerlauf)",
    images: [],
  };
}
