/**
 * What the list on the left of the room “Transkription” shows
 * (`apps/desktop/src/renderer/rooms/transcription/list/sections/transcriptionListItems.ts`): recordings with the state of their
 * lines, the diary per scan, the tally of photos, and where a moved context item lands.
 */
import {
  UNDESCRIBED_PHOTO_ID,
  VIEW_WITH_STACKED_PHOTOS,
} from "../../../../src/renderer/gallery/transcription/transcription-photo-fixture.ts";
import { describe, expect, it } from "vite-plus/test";
import {
  TRANSCRIPTION_VIEW,
  TRANSCRIPTION_VIEW_WITHOUT_CONTEXT,
} from "../../../../src/renderer/gallery/transcription/transcription-fixture.ts";
import {
  countRecordingsWithoutTranscriptLines,
  filterRecordingListItems,
  findDiaryEntryToOpen,
  getDiaryListItems,
  getPhotoSubjectListItems,
  getRecordingListItems,
} from "../../../../src/renderer/rooms/transcription/list/sections/transcriptionListItems.ts";

const RECORDING_LIST_ITEMS = getRecordingListItems(TRANSCRIPTION_VIEW, "byTime");

describe("recordings in the list of the room “Transkription”", () => {
  it("lists sound and video recordings in the order of the session with their line counts", () => {
    // Given the session of the design
    // When its recordings are listed
    const transcriptLineCountByLabel = Object.fromEntries(
      RECORDING_LIST_ITEMS.map((recordingListItem) => [
        recordingListItem.source.label,
        recordingListItem.transcriptLineCount,
      ]),
    );
    // Then every recording is there with its count, and nothing else
    expect(transcriptLineCountByLabel).toEqual({
      "A-01": 360,
      "V-01": 14,
      "V-03": 0,
      "V-02": 38,
      "V-04": 0,
      "V-05": 0,
      "A-02": 0,
    });
  });

  it("lists the recordings by their short label where that order is chosen", () => {
    // When the recordings are listed by label
    const recordingListItemsByLabel = getRecordingListItems(TRANSCRIPTION_VIEW, "byLabel");
    // Then both sound recordings come first, and the videos by their number
    expect(getLabels(recordingListItemsByLabel)).toEqual(["A-01", "A-02", "V-01", "V-02", "V-03", "V-04", "V-05"]);
    // And the word “Zeilen” still stands at the first row with lines
    expect(recordingListItemsByLabel[0]).toMatchObject({ hasTranscriptLineWord: true });
  });

  it("writes the word “Zeilen” only for the first recording with lines", () => {
    expect(RECORDING_LIST_ITEMS.filter((recordingListItem) => recordingListItem.hasTranscriptLineWord)).toHaveLength(1);
    expect(RECORDING_LIST_ITEMS[0]).toMatchObject({ hasTranscriptLineWord: true, transcriptLineCount: 360 });
  });

  it("marks recordings whose original is missing and does not count them as waiting for lines", () => {
    // Given V-04 and V-05 without their originals, V-03 and A-02 without lines
    // Then two are marked, and two others are counted
    expect(getLabels(RECORDING_LIST_ITEMS.filter((recordingListItem) => recordingListItem.isOriginalMissing))).toEqual([
      "V-04",
      "V-05",
    ]);
    expect(countRecordingsWithoutTranscriptLines(RECORDING_LIST_ITEMS)).toBe(2);
  });

  it("counts open notes and unread imported lines per recording", () => {
    // Given two notes on V-02, one of them ticked off, and three imported lines of V-01 not read yet
    const recordingListItems = getRecordingListItems(
      {
        ...TRANSCRIPTION_VIEW,
        sourceNotes: [
          { id: "n1", sourceId: "v2", fromMediaMs: null, toMediaMs: null, text: "prüfen", done: false },
          { id: "n2", sourceId: "v2", fromMediaMs: null, toMediaMs: null, text: "erledigt", done: true },
        ],
        transcriptLines: TRANSCRIPTION_VIEW.transcriptLines.map((transcriptLine, transcriptLineIndex) =>
          transcriptLine.sourceId === "v1" && transcriptLineIndex % 5 === 0
            ? { ...transcriptLine, isUnreadImport: true }
            : transcriptLine,
        ),
      },
      "byTime",
    );
    // Then each row carries its own counts
    const findItem = (id: string) => recordingListItems.find((recordingListItem) => recordingListItem.source.id === id);
    expect(findItem("v2")).toMatchObject({ openNoteCount: 1, unreadImportTranscriptLineCount: 0 });
    expect(findItem("v1")!.unreadImportTranscriptLineCount).toBeGreaterThan(0);
    expect(findItem("a1")).toMatchObject({ openNoteCount: 0 });
  });

  it.each`
    case                                  | isFiltering | openSourceId | labels
    ${"shows all without the filter"}     | ${false}    | ${"v2"}      | ${["A-01", "V-01", "V-03", "V-02", "V-04", "V-05", "A-02"]}
    ${"keeps the open one in the filter"} | ${true}     | ${"v2"}      | ${["V-03", "V-02", "A-02"]}
    ${"narrows to those without lines"}   | ${true}     | ${null}      | ${["V-03", "A-02"]}
  `("$case", ({ isFiltering, openSourceId, labels }) => {
    expect(getLabels([...filterRecordingListItems(RECORDING_LIST_ITEMS, isFiltering, openSourceId)])).toEqual(labels);
  });
});

describe("diary in the list of the room “Transkription”", () => {
  const diaryListItems = getDiaryListItems(TRANSCRIPTION_VIEW);

  it("has one row per scan with the pages it covers and how much is typed up", () => {
    // Given T-01 (one page, typed up) and T-02 (a notebook, two of three entries typed up, one context item)
    // Then each scan is one row; the context item is not counted
    expect(
      diaryListItems.map((diaryListItem) => ({
        label: diaryListItem.scan?.label,
        pages: [diaryListItem.firstDiaryPageLabel, diaryListItem.lastDiaryPageLabel],
        counts: [diaryListItem.transcribedDiaryEntryCount, diaryListItem.diaryEntries.length],
      })),
    ).toEqual([
      { label: "T-01", pages: ["1", "1"], counts: [1, 1] },
      { label: "T-02", pages: ["2", "A1"], counts: [2, 3] },
    ]);
  });

  it("opens the first entry not typed up, otherwise the first", () => {
    expect(findDiaryEntryToOpen(diaryListItems[0]!)!.label).toBe("T-01 · 1");
    expect(findDiaryEntryToOpen(diaryListItems[1]!)!.label).toBe("T-02 · 2");
  });

  it("adds a row for entries without a scan only when there are some", () => {
    // Given one more entry without a frame
    const diaryEntryWithoutScan = {
      ...TRANSCRIPTION_VIEW.diaryEntries[0]!,
      id: "free",
      frames: [],
      isTranscribed: false,
    };
    const withEntryWithoutScan = getDiaryListItems({
      ...TRANSCRIPTION_VIEW_WITHOUT_CONTEXT,
      diaryEntries: [...TRANSCRIPTION_VIEW_WITHOUT_CONTEXT.diaryEntries, diaryEntryWithoutScan],
    });
    // Then a last row without a scan holds it
    expect(withEntryWithoutScan).toHaveLength(3);
    expect(withEntryWithoutScan.at(-1)).toMatchObject({ scan: null, transcribedDiaryEntryCount: 0 });
    expect(getDiaryListItems(TRANSCRIPTION_VIEW_WITHOUT_CONTEXT)).toHaveLength(2);
  });
});

describe("photos in the list of the room “Transkription”", () => {
  const photoWithoutTime = TRANSCRIPTION_VIEW.sources.find(
    (source) => source.sourceKind === "photo" && source.startPlainDateTimeMs === null,
  )!;

  it("lists them by time, the one without a time last", () => {
    const photoSubjectListItems = getPhotoSubjectListItems(TRANSCRIPTION_VIEW);
    expect(photoSubjectListItems).toHaveLength(14);
    expect(photoSubjectListItems.at(-1)!.photoSubject.id).toBe(photoWithoutTime.id);
    const startTimes = photoSubjectListItems.slice(0, -1).map(({ photoSubject }) => photoSubject.startPlainDateTimeMs!);
    expect(startTimes).toEqual(startTimes.toSorted((a, b) => a - b));
  });

  it("leaves out photos kept as context: they stand under “Kontext”", () => {
    const context = [{ ...TRANSCRIPTION_VIEW.context[0]!, sourceId: photoWithoutTime.id }];
    const photoIds = getPhotoSubjectListItems({ ...TRANSCRIPTION_VIEW, context }).map(
      ({ photoSubject }) => photoSubject.id,
    );
    expect(photoIds).toHaveLength(13);
    expect(photoIds).not.toContain(photoWithoutTime.id);
  });

  it("gives a stack of photos one row that counts its photos", () => {
    const photoSubjectListItems = getPhotoSubjectListItems(VIEW_WITH_STACKED_PHOTOS);
    expect(photoSubjectListItems).toHaveLength(14);
    const photoCountById = new Map(photoSubjectListItems.map((item) => [item.photoSubject.id, item.photoCount]));
    expect(photoCountById.get(UNDESCRIBED_PHOTO_ID)).toBe(3);
  });
});

function getLabels(recordingListItems: typeof RECORDING_LIST_ITEMS) {
  return recordingListItems.map((recordingListItem) => recordingListItem.source.label);
}
