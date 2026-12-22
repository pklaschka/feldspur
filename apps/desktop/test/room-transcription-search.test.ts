/**
 * The search of the room “Transkription” (`apps/desktop/src/renderer/rooms/transcription/list/search.ts`) and where a
 * time asked for on the minimap leads (`minimapSeek.ts`).
 */
import { describe, expect, it } from "vite-plus/test";
import { TRANSCRIPTION_VIEW } from "../src/renderer/gallery/transcription-fixture.ts";
import { getSessionPlainDateTimeMs } from "../src/renderer/gallery/material-fixture.ts";
import {
  findNextRecordingPoint,
  findRecordingPointAtPlainDateTimeMs,
} from "../src/renderer/rooms/transcription/minimapSeek.ts";
import {
  isSearching,
  MAX_SEARCH_HIT_COUNT,
  searchTranscription,
} from "../src/renderer/rooms/transcription/list/search.ts";
import type { SessionView } from "../src/shared/api.ts";

const NOTE = {
  id: "n1",
  sourceId: "v2",
  fromMediaMs: 60_000,
  toMediaMs: 90_000,
  text: "Marktaufsicht prüfen",
  done: false,
};
const VIEW_WITH_NOTE: SessionView = { ...TRANSCRIPTION_VIEW, notes: [NOTE] };

describe("search of the room “Transkription”", () => {
  it.each`
    listSearchText | searches
    ${""}          | ${false}
    ${" a "}       | ${false}
    ${"ab"}        | ${true}
  `("searches for “$listSearchText”: $searches", ({ listSearchText, searches }) => {
    expect(isSearching(listSearchText)).toBe(searches);
    if (!searches) expect(searchTranscription(TRANSCRIPTION_VIEW, listSearchText).hitCount).toBe(0);
  });

  it("finds lines by every word typed, whatever its case and accents, and opens them at their point", () => {
    // Given lines that say “Die Kisten kommen morgens um sechs …”
    // When two of its words are typed in another order and case
    const { hits, hitCount } = searchTranscription(TRANSCRIPTION_VIEW, "SECHS kisten");
    // Then every such line is a hit that leads to its point in its recording
    expect(hitCount).toBeGreaterThan(0);
    const firstHit = hits[0]!;
    const transcriptLine = TRANSCRIPTION_VIEW.transcriptLines.find(
      (candidate) =>
        firstHit.highlight?.kind === "transcriptLine" && candidate.id === firstHit.highlight.transcriptLineId,
    )!;
    expect(firstHit).toMatchObject({
      subjectSearch: { source: transcriptLine.sourceId, at: transcriptLine.atMediaMs },
      plainDateTimeMs: transcriptLine.plainDateTimeMs,
    });
    expect(hits.every((hit) => hit.text.includes("Kisten"))).toBe(true);
  });

  it("finds a line by its speaker label together with a word", () => {
    const { hits } = searchTranscription(TRANSCRIPTION_VIEW, "b1 kollegin");
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((hit) => hit.speaker === "B1")).toBe(true);
  });

  it("finds diary entries, context items and notes, those without a time last", () => {
    // Given a typed-up entry, the context item “Zwischenstand” and a note on V-02
    // When each is searched for
    const diaryHits = searchTranscription(TRANSCRIPTION_VIEW, "zufahrt frei").hits.filter((hit) => hit.speaker === "");
    const contextHits = searchTranscription(TRANSCRIPTION_VIEW, "zwischenstand").hits;
    const noteHits = searchTranscription(VIEW_WITH_NOTE, "marktaufsicht").hits;
    // Then each leads to its own place
    expect(diaryHits.map((hit) => hit.label)).toContain("T-01 · 1");
    expect(diaryHits.find((hit) => hit.label === "T-01 · 1")!.subjectSearch).toEqual({ diaryEntry: "e1" });
    expect(contextHits.at(-1)).toMatchObject({ label: "K 1", plainDateTimeMs: null });
    expect(noteHits).toHaveLength(1);
    expect(noteHits[0]).toMatchObject({
      label: "V-02",
      subjectSearch: { source: "v2", at: 60_000 },
      highlight: { kind: "sourceNote", sourceNoteId: "n1" },
    });
  });

  it("sorts hits by time and shows at most the limit while counting all", () => {
    // Given 412 lines, each with a speaker label that contains “b” or “t”
    const { hits, hitCount } = searchTranscription(TRANSCRIPTION_VIEW, "er");
    // Then the count names them all, the list stops at the limit and runs forward in time
    expect(hitCount).toBeGreaterThan(MAX_SEARCH_HIT_COUNT);
    expect(hits).toHaveLength(MAX_SEARCH_HIT_COUNT);
    const times = hits.map((hit) => hit.plainDateTimeMs ?? Number.POSITIVE_INFINITY);
    expect(times).toEqual(times.toSorted((a, b) => a - b));
  });

  it("stays fast in a session with 5 000 lines", () => {
    // Given a transcript of 5 000 lines
    const transcriptLine = TRANSCRIPTION_VIEW.transcriptLines[0]!;
    const transcriptLines = Array.from({ length: 5000 }, (_, transcriptLineIndex) => ({
      ...transcriptLine,
      id: `many-${transcriptLineIndex}`,
      text: `${transcriptLine.text} Nummer ${transcriptLineIndex}`,
    }));
    const sessionView = { ...TRANSCRIPTION_VIEW, transcriptLines };
    searchTranscription(sessionView, "warm up");
    // When it is searched
    const startedAt = performance.now();
    const { hitCount } = searchTranscription(sessionView, "nummer 4999");
    const durationMs = performance.now() - startedAt;
    // Then the one line is found well within a frame or two (generous, for slow test machines)
    expect(hitCount).toBe(1);
    expect(durationMs).toBeLessThan(100);
  });
});

describe("a time asked for on the minimap of the room “Transkription”", () => {
  const findSource = (id: string) => TRANSCRIPTION_VIEW.sources.find((source) => source.id === id)!;
  const AT_10_40 = getSessionPlainDateTimeMs(10, 40);

  it("stays in the open recording if it runs at that time", () => {
    const recordingPoint = findRecordingPointAtPlainDateTimeMs(TRANSCRIPTION_VIEW, AT_10_40, findSource("v2"));
    expect(recordingPoint).toMatchObject({ source: { id: "v2" }, atMediaMs: 6 * 60_000 + 48_000 });
  });

  it("prefers a recording of the same device, otherwise the one with the most lines", () => {
    // Given V-01 open (the tripod camera, over at 10:21); at 10:40 the tripod's V-02 and the recorder's A-01 run
    expect(findRecordingPointAtPlainDateTimeMs(TRANSCRIPTION_VIEW, AT_10_40, findSource("v1"))!.source.id).toBe("v2");
    // Given the phone's V-03 open, or nothing: A-01 has the most lines
    expect(findRecordingPointAtPlainDateTimeMs(TRANSCRIPTION_VIEW, AT_10_40, findSource("v3"))!.source.id).toBe("a1");
    expect(findRecordingPointAtPlainDateTimeMs(TRANSCRIPTION_VIEW, AT_10_40, null)!.source.id).toBe("a1");
  });

  it("leads to the end of a recording at the moment it ends, unless another one runs", () => {
    // Given A-02, the last recording of the session, and V-01, during which A-01 goes on
    const lastRecording = findSource("a2");
    const lastEnd = lastRecording.endPlainDateTimeMs!;
    expect(findRecordingPointAtPlainDateTimeMs(TRANSCRIPTION_VIEW, lastEnd, null)).toMatchObject({
      source: { id: "a2" },
      atMediaMs: lastEnd - lastRecording.startPlainDateTimeMs!,
    });
    const endOfFirstVideo = findSource("v1").endPlainDateTimeMs!;
    expect(findRecordingPointAtPlainDateTimeMs(TRANSCRIPTION_VIEW, endOfFirstVideo, null)!.source.id).toBe("a1");
  });

  it("leads nowhere when no recording runs", () => {
    expect(
      findRecordingPointAtPlainDateTimeMs(TRANSCRIPTION_VIEW, getSessionPlainDateTimeMs(12, 50), findSource("v2")),
    ).toBeNull();
  });

  describe("a key that stepped into a stretch without a recording (12:31 to 13:05)", () => {
    const IN_THE_GAP = getSessionPlainDateTimeMs(12, 50);

    it("goes on to the start of the next recording when it stepped later", () => {
      expect(findNextRecordingPoint(TRANSCRIPTION_VIEW, IN_THE_GAP, "later")).toMatchObject({
        source: { id: "a2" },
        atMediaMs: 0,
      });
    });

    it("goes back to a minute before the end of the recording before when it stepped earlier", () => {
      // A-01 runs until 12:31 and is 2 h 29 min long.
      expect(findNextRecordingPoint(TRANSCRIPTION_VIEW, IN_THE_GAP, "earlier")).toMatchObject({
        source: { id: "a1" },
        atMediaMs: 148 * 60_000,
      });
    });

    it("leads nowhere when no recording lies that way", () => {
      expect(findNextRecordingPoint(TRANSCRIPTION_VIEW, getSessionPlainDateTimeMs(13, 50), "later")).toBeNull();
      expect(findNextRecordingPoint(TRANSCRIPTION_VIEW, getSessionPlainDateTimeMs(9, 0), "earlier")).toBeNull();
    });

    it("lands at the start of a recording shorter than a minute when it stepped earlier", () => {
      const shortRecording = {
        ...findSource("a2"),
        id: "short",
        endPlainDateTimeMs: getSessionPlainDateTimeMs(13, 5) + 20_000,
      };
      const sessionView = { sources: [shortRecording] };
      expect(findNextRecordingPoint(sessionView, getSessionPlainDateTimeMs(13, 30), "earlier")).toMatchObject({
        source: { id: "short" },
        atMediaMs: 0,
      });
    });
  });
});
