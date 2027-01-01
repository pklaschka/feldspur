/**
 * The search of the room “Transkription”
 * (`apps/desktop/src/renderer/rooms/transcription/model/list/transcriptionSearch.ts`).
 */
import { describe, expect, it } from "vite-plus/test";
import { TRANSCRIPTION_VIEW } from "../../../../src/renderer/gallery/transcription/transcription-fixture.ts";
import {
  isSearching,
  MAX_SEARCH_HIT_COUNT,
  searchTranscription,
} from "../../../../src/renderer/rooms/transcription/model/list/transcriptionSearch.ts";
import type { SessionView } from "../../../../src/shared/api/index.ts";

const NOTE = {
  id: "n1",
  sourceId: "v2",
  fromMediaMs: 60_000,
  toMediaMs: 90_000,
  text: "Marktaufsicht prüfen",
  done: false,
};
const VIEW_WITH_NOTE: SessionView = { ...TRANSCRIPTION_VIEW, sourceNotes: [NOTE] };

describe("search of the room “Transkription”", () => {
  it.each`
    transcriptSearchQuery | searches
    ${""}                 | ${false}
    ${" a "}              | ${false}
    ${"ab"}               | ${true}
  `("searches for “$transcriptSearchQuery”: $searches", ({ transcriptSearchQuery, searches }) => {
    expect(isSearching(transcriptSearchQuery)).toBe(searches);
    if (!searches) expect(searchTranscription(TRANSCRIPTION_VIEW, transcriptSearchQuery).hitCount).toBe(0);
  });

  it("finds lines by every word typed, whatever its case and accents, and opens them at their point", () => {
    // Given lines that say “Die Kisten kommen morgens um sechs …”
    // When two of its words are typed in another order and case
    const { hits, hitCount } = searchTranscription(TRANSCRIPTION_VIEW, "SECHS kisten");
    // Then every such line is a hit that leads to its point in its recording
    expect(hitCount).toBeGreaterThan(0);
    const firstHit = hits[0]!;
    const transcriptLine = TRANSCRIPTION_VIEW.transcriptLines.find(
      (candidate) => firstHit.foundIn.kind === "transcriptLine" && candidate.id === firstHit.foundIn.transcriptLineId,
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

  it.each(["short", "full"] as const)(
    "shows of a diary entry the text the word stands in, also with the other entry mode chosen (%s)",
    (diaryEntryMode) => {
      // Given: an entry whose two forms share no word
      const texts = { shortText: "Regen am Tor", fullText: "Die Händlerin packt ein" };
      const diaryEntries = TRANSCRIPTION_VIEW.diaryEntries.map((diaryEntry) =>
        diaryEntry.id === "e1" ? { ...diaryEntry, ...texts, diaryEntryMode } : diaryEntry,
      );
      // When
      const [shortHit, fullHit] = ["regen", "händlerin"].map((searchQuery) =>
        searchTranscription({ ...TRANSCRIPTION_VIEW, diaryEntries }, searchQuery).hits.find(
          (hit) => hit.label === "T-01 · 1",
        ),
      );
      // Then
      expect(shortHit!.text).toBe(texts.shortText);
      expect(fullHit!.text).toBe(texts.fullText);
    },
  );

  it("shows of a diary entry the text where the words stand side by side, not the chosen entry mode", () => {
    // Given
    const texts = { shortText: "Regen, das Tor zu", fullText: "Vor dem Tor Regen" };
    const diaryEntries = TRANSCRIPTION_VIEW.diaryEntries.map((diaryEntry) =>
      diaryEntry.id === "e1" ? { ...diaryEntry, ...texts, diaryEntryMode: "short" as const } : diaryEntry,
    );
    // When
    const { hits } = searchTranscription({ ...TRANSCRIPTION_VIEW, diaryEntries }, "regen tor");
    // Then
    expect(hits.find((hit) => hit.label === "T-01 · 1")!.text).toBe(texts.fullText);
  });

  it("finds diary entries, context items and notes, those without a time last", () => {
    // Given a typed-up entry, the context item “Zwischenstand” and a note on V-02
    // When each is searched for
    const diaryEntryHits = searchTranscription(TRANSCRIPTION_VIEW, "zufahrt frei").hits.filter(
      (hit) => hit.speaker === "",
    );
    const contextHits = searchTranscription(TRANSCRIPTION_VIEW, "zwischenstand").hits;
    const noteHits = searchTranscription(VIEW_WITH_NOTE, "marktaufsicht").hits;
    // Then each leads to its own place
    expect(diaryEntryHits.map((hit) => hit.label)).toContain("T-01 · 1");
    expect(diaryEntryHits.find((hit) => hit.label === "T-01 · 1")!.subjectSearch).toEqual({ diaryEntry: "e1" });
    expect(contextHits.at(-1)).toMatchObject({ label: "K 1", plainDateTimeMs: null });
    expect(noteHits).toHaveLength(1);
    expect(noteHits[0]).toMatchObject({
      label: "V-02",
      subjectSearch: { source: "v2", at: 60_000 },
      foundIn: { kind: "sourceNote", sourceNoteId: "n1" },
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

  it("stays fast with 500 long diary entries that the search does not find", () => {
    // Given entries with 2 000 characters in each of their two forms
    const diaryEntry = TRANSCRIPTION_VIEW.diaryEntries.find(({ diaryEntryKind }) => diaryEntryKind !== "context")!;
    const longText = "Die Hände schichten Körbe. ".repeat(75);
    const diaryEntries = Array.from({ length: 500 }, (_, diaryEntryIndex) => ({
      ...diaryEntry,
      id: `many-${diaryEntryIndex}`,
      shortText: longText,
      fullText: `${longText} Nummer ${diaryEntryIndex}`,
    }));
    const sessionView = { ...TRANSCRIPTION_VIEW, diaryEntries };
    searchTranscription(sessionView, "warm up");
    // When they are searched
    const startedAt = performance.now();
    const { hitCount } = searchTranscription(sessionView, "nummer 499");
    const durationMs = performance.now() - startedAt;
    // Then only the entry found is looked at closely (generous, for slow test machines)
    expect(hitCount).toBe(1);
    expect(durationMs).toBeLessThan(300);
  });
});
