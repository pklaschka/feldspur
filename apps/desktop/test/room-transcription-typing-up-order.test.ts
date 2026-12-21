/**
 * The order of typing up in the room “Transkription”
 * (`apps/desktop/src/renderer/rooms/transcription/diary/typingUpOrder.ts`): which stop follows which, where “Nächster
 * Eintrag” leads, when the room's work is done, and the tally after “Fertig”.
 */
import { describe, expect, it } from "vite-plus/test";
import { DIARY_ENTRY_WITHOUT_SCAN } from "../src/renderer/gallery/timeline-diary-fixture.ts";
import { TRANSCRIPTION_VIEW } from "../src/renderer/gallery/transcription-fixture.ts";
import {
  getDiaryEntryPlaceOnScan,
  getOpenTypingUpStops,
  getTypedUpTally,
  getTypingUpNeighbors,
  getTypingUpOrder,
  isTranscriptionWorkDone,
} from "../src/renderer/rooms/transcription/diary/typingUpOrder.ts";
import type { DiaryEntryView, SessionView } from "../src/shared/api.ts";

const getLabels = (stops: readonly { diaryEntry: DiaryEntryView }[]) => stops.map((stop) => stop.diaryEntry.label);
const findDiaryEntry = (label: string) =>
  TRANSCRIPTION_VIEW.diaryEntries.find((diaryEntry) => diaryEntry.label === label)!;

/** The session of the design with changed diary entries. */
const getViewWithDiaryEntries = (
  change: (diaryEntries: DiaryEntryView[]) => DiaryEntryView[],
): Pick<SessionView, "sources" | "diaryEntries" | "context"> => ({
  ...TRANSCRIPTION_VIEW,
  diaryEntries: change(TRANSCRIPTION_VIEW.diaryEntries),
});

describe("order of typing up", () => {
  it("leads through the entries on scans first, then framed context, then what has no scan", () => {
    // Given the session of the design and an entry without a scan
    const sessionView = getViewWithDiaryEntries((diaryEntries) => [DIARY_ENTRY_WITHOUT_SCAN, ...diaryEntries]);
    // When the order is computed
    // Then the entries follow scan and page, K 2 (framed) comes after them, and the two without a scan come last
    expect(getLabels(getTypingUpOrder(sessionView))).toEqual([
      "T-01 · 1",
      "T-02 · 1",
      "T-02 · 2",
      "T-02 · 3",
      "K 2",
      "T · 6",
      "K 1",
    ]);
  });

  it("puts a margin note directly after its entry", () => {
    // Given a margin note of T-02 · 1 that lies on a later scan page than T-02 · 2
    const marginNote: DiaryEntryView = {
      ...findDiaryEntry("T-02 · 3"),
      id: "e-margin",
      number: 9,
      label: "T-02 · 4",
      kind: "marginNote",
      marginNoteOfDiaryEntryId: findDiaryEntry("T-02 · 1").id,
    };
    const sessionView = getViewWithDiaryEntries((diaryEntries) => [...diaryEntries, marginNote]);
    // Then it follows its entry, before T-02 · 2
    expect(getLabels(getTypingUpOrder(sessionView)).slice(0, 4)).toEqual([
      "T-01 · 1",
      "T-02 · 1",
      "T-02 · 4",
      "T-02 · 2",
    ]);
  });

  it("names the stops around an entry and the two after it", () => {
    const typingUpOrder = getTypingUpOrder(TRANSCRIPTION_VIEW);
    const neighbors = getTypingUpNeighbors(typingUpOrder, findDiaryEntry("T-02 · 2").id);
    expect(neighbors.previousStop?.diaryEntry.label).toBe("T-02 · 1");
    expect(neighbors.nextStop?.diaryEntry.label).toBe("T-02 · 3");
    expect(neighbors.isNextStopWrapped).toBe(false);
    expect(getLabels(neighbors.upcomingStops)).toEqual(["T-02 · 3", "K 2"]);
  });

  it("leads from the end of the order back to the first stop that is not typed up", () => {
    // Given the last stop of the order, with T-02 · 2 and K 2 still open
    const typingUpOrder = getTypingUpOrder(TRANSCRIPTION_VIEW);
    const neighbors = getTypingUpNeighbors(typingUpOrder, typingUpOrder.at(-1)!.diaryEntry.id);
    // Then “Nächster Eintrag” wraps to T-02 · 2, and nothing comes after
    expect(neighbors.followingStop).toBeNull();
    expect(neighbors.nextStop?.diaryEntry.label).toBe("T-02 · 2");
    expect(neighbors.isNextStopWrapped).toBe(true);
    expect(neighbors.upcomingStops).toEqual([]);
  });

  it("has no next stop for the only stop there is, and none before the first", () => {
    const sessionView = getViewWithDiaryEntries((diaryEntries) => diaryEntries.slice(0, 1));
    const neighbors = getTypingUpNeighbors(getTypingUpOrder(sessionView), sessionView.diaryEntries[0]!.id);
    expect(neighbors).toMatchObject({ previousStop: null, nextStop: null, isNextStopWrapped: false });
  });

  it("counts an entry among those of its scan, without context items", () => {
    const typingUpOrder = getTypingUpOrder(TRANSCRIPTION_VIEW);
    expect(getDiaryEntryPlaceOnScan(typingUpOrder, findDiaryEntry("T-02 · 2"))).toEqual({
      diaryEntryNumberOnScan: 2,
      diaryEntryCountOnScan: 3,
    });
  });
});

describe("work of the room “Transkription”", () => {
  it("is not done while an entry or a framed context item waits", () => {
    expect(getLabels(getOpenTypingUpStops(getTypingUpOrder(TRANSCRIPTION_VIEW)))).toEqual(["T-02 · 2", "K 2"]);
    expect(isTranscriptionWorkDone(TRANSCRIPTION_VIEW)).toBe(false);
  });

  it("is done once every entry and framed context item is typed up, whatever the form", () => {
    const sessionView = getViewWithDiaryEntries((diaryEntries) =>
      diaryEntries.map((diaryEntry) => ({ ...diaryEntry, isTypedUp: true })),
    );
    expect(isTranscriptionWorkDone(sessionView)).toBe(true);
  });

  it("is not done in a session without a diary, and a context text alone does not make it so", () => {
    expect(isTranscriptionWorkDone({ diaryEntries: [] })).toBe(false);
    expect(isTranscriptionWorkDone({ diaryEntries: [{ ...findDiaryEntry("K 1"), isTypedUp: true }] })).toBe(false);
  });

  it("does not wait for a context text without a scan", () => {
    const sessionView = getViewWithDiaryEntries((diaryEntries) =>
      diaryEntries.map((diaryEntry) => ({ ...diaryEntry, isTypedUp: diaryEntry.label !== "K 1" })),
    );
    expect(isTranscriptionWorkDone(sessionView)).toBe(true);
  });

  it("tallies entries with text and as scan, and context items apart", () => {
    // Given the design's session: three entries with full text, T-02 · 2 as scan, two context items
    expect(getTypedUpTally(TRANSCRIPTION_VIEW)).toEqual({
      diaryEntryCount: 4,
      withTextCount: 3,
      scanOnlyCount: 1,
      contextCount: 2,
    });
  });
});
