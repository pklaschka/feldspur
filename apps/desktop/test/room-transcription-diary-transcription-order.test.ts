/**
 * The order of typing up in the room “Transkription”
 * (`apps/desktop/src/renderer/rooms/transcription/diary/diaryTranscriptionOrder.ts`): which item follows which, where
 * “Nächster Eintrag” leads, when the room's work is done, and the tally after “Fertig”.
 */
import { describe, expect, it } from "vite-plus/test";
import { DIARY_ENTRY_WITHOUT_SCAN } from "../src/renderer/gallery/timeline-diary-fixture.ts";
import { TRANSCRIPTION_VIEW } from "../src/renderer/gallery/transcription-fixture.ts";
import {
  getDiaryEntryPlaceOnScan,
  getOpenDiaryTranscriptionItems,
  getDiaryTranscriptionNeighbors,
  getDiaryTranscriptionOrder,
  isTranscriptionWorkDone,
} from "../src/renderer/rooms/transcription/diary/diaryTranscriptionOrder.ts";
import { getDiaryTranscriptionTally } from "../src/renderer/rooms/transcription/diary/diaryTranscriptionTally.ts";
import { getDiaryListItems } from "../src/renderer/rooms/transcription/list/transcriptionListItems.ts";
import type { DiaryEntryView, SessionView } from "../src/shared/api.ts";

const getLabels = (diaryTranscriptionItems: readonly { diaryEntry: DiaryEntryView }[]) =>
  diaryTranscriptionItems.map((diaryTranscriptionItem) => diaryTranscriptionItem.diaryEntry.label);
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
    expect(getLabels(getDiaryTranscriptionOrder(sessionView))).toEqual([
      "T-01 · 1",
      "T-02 · 1",
      "T-02 · 2",
      "T-02 · 3",
      "K 2",
      "T · 6",
      "K 1",
    ]);
  });

  it("counts an entry on a further image of a page to the scan of that page", () => {
    // Given T-01 · 1 framed on an image that was added to the page of T-01 later
    const firstDiaryEntry = findDiaryEntry("T-01 · 1");
    const mainScan = TRANSCRIPTION_VIEW.sources.find((source) => source.id === firstDiaryEntry.frames[0]!.sourceId)!;
    const sources = [...TRANSCRIPTION_VIEW.sources, { ...mainScan, id: "part", partOf: mainScan.id }];
    const onFurtherImage = { ...firstDiaryEntry, frames: [{ ...firstDiaryEntry.frames[0]!, sourceId: "part" }] };
    const sessionView = {
      ...getViewWithDiaryEntries((diaryEntries) =>
        diaryEntries.map((diaryEntry) => (diaryEntry.id === firstDiaryEntry.id ? onFurtherImage : diaryEntry)),
      ),
      sources,
      scanPages: TRANSCRIPTION_VIEW.scanPages,
    };
    // Then it keeps its place in the order, in the list and among the entries of its scan
    const diaryTranscriptionOrder = getDiaryTranscriptionOrder(sessionView);
    expect(getLabels(diaryTranscriptionOrder)[0]).toBe("T-01 · 1");
    expect(getDiaryEntryPlaceOnScan(sources, diaryTranscriptionOrder, onFurtherImage)).toEqual({
      diaryEntryNumberOnScan: 1,
      diaryEntryCountOnScan: 1,
    });
    expect(getDiaryListItems(sessionView)[0]!.diaryEntries.map(({ label }) => label)).toEqual(["T-01 · 1"]);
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
    expect(getLabels(getDiaryTranscriptionOrder(sessionView)).slice(0, 4)).toEqual([
      "T-01 · 1",
      "T-02 · 1",
      "T-02 · 4",
      "T-02 · 2",
    ]);
  });

  it("names the items around an entry and the two after it", () => {
    const diaryTranscriptionOrder = getDiaryTranscriptionOrder(TRANSCRIPTION_VIEW);
    const neighbors = getDiaryTranscriptionNeighbors(diaryTranscriptionOrder, findDiaryEntry("T-02 · 2").id);
    expect(neighbors.previousDiaryTranscriptionItem?.diaryEntry.label).toBe("T-02 · 1");
    expect(neighbors.nextDiaryTranscriptionItem?.diaryEntry.label).toBe("T-02 · 3");
    expect(neighbors.isNextDiaryTranscriptionItemWrapped).toBe(false);
    expect(getLabels(neighbors.upcomingDiaryTranscriptionItems)).toEqual(["T-02 · 3", "K 2"]);
  });

  it("leads from the end of the order back to the first item that is not typed up", () => {
    // Given the last item of the order, with T-02 · 2 and K 2 still open
    const diaryTranscriptionOrder = getDiaryTranscriptionOrder(TRANSCRIPTION_VIEW);
    const neighbors = getDiaryTranscriptionNeighbors(
      diaryTranscriptionOrder,
      diaryTranscriptionOrder.at(-1)!.diaryEntry.id,
    );
    // Then “Nächster Eintrag” wraps to T-02 · 2, and nothing comes after
    expect(neighbors.followingDiaryTranscriptionItem).toBeNull();
    expect(neighbors.nextDiaryTranscriptionItem?.diaryEntry.label).toBe("T-02 · 2");
    expect(neighbors.isNextDiaryTranscriptionItemWrapped).toBe(true);
    expect(neighbors.upcomingDiaryTranscriptionItems).toEqual([]);
  });

  it("has no next item for the only item there is, and none before the first", () => {
    const sessionView = getViewWithDiaryEntries((diaryEntries) => diaryEntries.slice(0, 1));
    const neighbors = getDiaryTranscriptionNeighbors(
      getDiaryTranscriptionOrder(sessionView),
      sessionView.diaryEntries[0]!.id,
    );
    expect(neighbors).toMatchObject({
      previousDiaryTranscriptionItem: null,
      nextDiaryTranscriptionItem: null,
      isNextDiaryTranscriptionItemWrapped: false,
    });
  });

  it("counts an entry among those of its scan, without context items", () => {
    const diaryTranscriptionOrder = getDiaryTranscriptionOrder(TRANSCRIPTION_VIEW);
    expect(
      getDiaryEntryPlaceOnScan(TRANSCRIPTION_VIEW.sources, diaryTranscriptionOrder, findDiaryEntry("T-02 · 2")),
    ).toEqual({
      diaryEntryNumberOnScan: 2,
      diaryEntryCountOnScan: 3,
    });
  });
});

describe("work of the room “Transkription”", () => {
  it("is not done while an entry or a framed context item waits", () => {
    expect(getLabels(getOpenDiaryTranscriptionItems(getDiaryTranscriptionOrder(TRANSCRIPTION_VIEW)))).toEqual([
      "T-02 · 2",
      "K 2",
    ]);
    expect(isTranscriptionWorkDone(TRANSCRIPTION_VIEW)).toBe(false);
  });

  it("is done once every entry and framed context item is typed up, whatever the form", () => {
    const sessionView = getViewWithDiaryEntries((diaryEntries) =>
      diaryEntries.map((diaryEntry) => ({ ...diaryEntry, isTranscribed: true })),
    );
    expect(isTranscriptionWorkDone(sessionView)).toBe(true);
  });

  it("is not done in a session without a diary, and a context text alone does not make it so", () => {
    expect(isTranscriptionWorkDone({ diaryEntries: [] })).toBe(false);
    expect(isTranscriptionWorkDone({ diaryEntries: [{ ...findDiaryEntry("K 1"), isTranscribed: true }] })).toBe(false);
  });

  it("does not wait for a context text without a scan", () => {
    const sessionView = getViewWithDiaryEntries((diaryEntries) =>
      diaryEntries.map((diaryEntry) => ({ ...diaryEntry, isTranscribed: diaryEntry.label !== "K 1" })),
    );
    expect(isTranscriptionWorkDone(sessionView)).toBe(true);
  });

  it("counts entries without a time apart, with the margin notes on them: the session transcript leaves them out", () => {
    const entry = findDiaryEntry("T-01 · 1");
    const marginNote = { ...entry, id: "e-margin", kind: "marginNote" as const, marginNoteOfDiaryEntryId: entry.id };
    const getTallyOf = (notedAtPlainTimeString: string | null) =>
      getDiaryTranscriptionTally({
        diaryEntries: [
          { ...entry, notedAtPlainTimeString },
          { ...marginNote, notedAtPlainTimeString: null },
        ],
        context: [],
      });
    expect(getTallyOf("10:12")).toMatchObject({ diaryEntryCount: 2, untimedCount: 0 });
    expect(getTallyOf(null)).toMatchObject({ diaryEntryCount: 0, untimedCount: 2 });
  });

  it("tallies entries with text and as scan, and context items apart", () => {
    // Given the design's session: three entries with full text, T-02 · 2 as scan, two context items
    expect(getDiaryTranscriptionTally(TRANSCRIPTION_VIEW)).toEqual({
      diaryEntryCount: 4,
      withTextCount: 3,
      scanOnlyCount: 1,
      untimedCount: 0,
      contextCount: 2,
    });
  });
});
