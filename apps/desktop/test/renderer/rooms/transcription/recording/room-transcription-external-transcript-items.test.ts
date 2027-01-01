/**
 * What other tracks contain while a recording runs, and how it is inserted between the recording's own lines
 * (`apps/desktop/src/renderer/rooms/transcription/model/recordingTranscript/externalTranscriptItems.ts`).
 */
import { describe, expect, it } from "vite-plus/test";
import { getSessionPlainDateTimeMs } from "../../../../../src/renderer/gallery/fixtures/material-fixture.ts";
import { TRANSCRIPTION_VIEW } from "../../../../../src/renderer/gallery/transcription/transcription-fixture.ts";
import {
  getConcurrentRecordings,
  getExternalTranscriptItems,
  getSameMomentAtMediaMs,
  getTranscriptListItems,
} from "../../../../../src/renderer/rooms/transcription/model/recordingTranscript/externalTranscriptItems.ts";
import type { SessionView, TranscriptLineView } from "../../../../../src/shared/api/index.ts";

/** V-02 runs 10:33:12 to 10:52:16; the recorder A-01 runs all the while, V-03 has ended before. */
const VIDEO = getSource("v2");

const OWN_TRANSCRIPT_LINE = createTranscriptLine("v2", "own", getSessionPlainDateTimeMs(10, 40, 11));
const VIEW: SessionView = {
  ...TRANSCRIPTION_VIEW,
  transcriptLines: [
    OWN_TRANSCRIPT_LINE,
    createTranscriptLine("a1", "recorder-during", getSessionPlainDateTimeMs(10, 40, 11)),
    createTranscriptLine("a1", "recorder-before", getSessionPlainDateTimeMs(10, 20)),
    createTranscriptLine("a1", "recorder-after", getSessionPlainDateTimeMs(11, 30)),
  ],
};

describe("other tracks during a recording", () => {
  it("finds lines of other recordings, photos and diary entries inside the recording's time, by time", () => {
    // Given V-02 with a line of the recorder during it, and lines before and after
    // When the other tracks are asked for
    const externalTranscriptItems = getExternalTranscriptItems(VIEW, VIDEO);
    // Then only what falls inside the recording is there, each at its point in V-02, in order
    const otherTranscriptLines = externalTranscriptItems.filter(
      (externalTranscriptItem) => externalTranscriptItem.kind === "externalTranscriptLine",
    );
    expect(otherTranscriptLines.map((externalTranscriptItem) => externalTranscriptItem.transcriptLine.id)).toEqual([
      "recorder-during",
    ]);
    expect(otherTranscriptLines[0]!.atMediaMs).toBe(OWN_TRANSCRIPT_LINE.atMediaMs);
    const photoLabels = externalTranscriptItems
      .filter((externalTranscriptItem) => externalTranscriptItem.kind === "photo")
      .map((externalTranscriptItem) => externalTranscriptItem.source.label);
    expect(photoLabels).toEqual(["F-010", "F-011", "F-012", "F-013", "F-015", "F-016", "F-017"]);
    const pointsInRecording = externalTranscriptItems.map((externalTranscriptItem) => externalTranscriptItem.atMediaMs);
    expect(pointsInRecording).toEqual(pointsInRecording.toSorted((a, b) => a - b));
    expect(Math.min(...pointsInRecording)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...pointsInRecording)).toBeLessThanOrEqual(VIDEO.durationMs!);
  });

  it("includes a diary entry noted while the recording runs, at the time it was noted", () => {
    // Given an entry noted at 10:45 that looks back on the quarter hour before
    const notedAtPlainDateTimeMs = getSessionPlainDateTimeMs(10, 45);
    const diaryEntry = {
      ...TRANSCRIPTION_VIEW.diaryEntries[0]!,
      id: "noted-during",
      lookbackRange: {
        startPlainDateTimeMs: notedAtPlainDateTimeMs - 900_000,
        endPlainDateTimeMs: notedAtPlainDateTimeMs,
      },
    };
    // When the other tracks of V-02 are asked for
    const externalTranscriptItems = getExternalTranscriptItems({ ...VIEW, diaryEntries: [diaryEntry] }, VIDEO);
    // Then the entry is at 10:45 in the recording
    const diaryEntryItem = externalTranscriptItems.find(
      (externalTranscriptItem) => externalTranscriptItem.kind === "diaryEntry",
    )!;
    expect(diaryEntryItem.atMediaMs).toBe(notedAtPlainDateTimeMs - VIDEO.startPlainDateTimeMs!);
  });

  it("shows where another recording begins, with or without lines, but not one that follows on", () => {
    // Given the recorder A-01, and a recording that begins right where it ends
    const recorder = getSource("a1");
    const following = {
      ...recorder,
      id: "following",
      label: "A-99",
      startPlainDateTimeMs: recorder.endPlainDateTimeMs,
      endPlainDateTimeMs: recorder.endPlainDateTimeMs! + 60_000,
    };
    const sources = [...TRANSCRIPTION_VIEW.sources, following];
    // When the other tracks of the recorder are asked for
    const starts = getExternalTranscriptItems({ sources, transcriptLines: [], diaryEntries: [] }, recorder).filter(
      (externalTranscriptItem) => externalTranscriptItem.kind === "recordingStart",
    );
    // Then V-02 is listed where it begins, though it has no line; neither A-01 itself nor the recording that follows it
    // is there
    expect(starts.find((start) => start.source.id === VIDEO.id)?.atMediaMs).toBe(
      VIDEO.startPlainDateTimeMs! - recorder.startPlainDateTimeMs!,
    );
    expect(starts.map((start) => start.source.label)).not.toContain("A-01");
    expect(starts.map((start) => start.source.label)).not.toContain("A-99");
    // And V-02 does not show the recorder, which ran before it began
    const labelsDuringVideo = getExternalTranscriptItems(VIEW, VIDEO).flatMap((externalTranscriptItem) =>
      externalTranscriptItem.kind === "recordingStart" ? [externalTranscriptItem.source.label] : [],
    );
    expect(labelsDuringVideo).not.toContain("A-01");
  });

  it("finds nothing for a recording without a place on the time axis", () => {
    expect(
      getExternalTranscriptItems(VIEW, { ...VIDEO, startPlainDateTimeMs: null, endPlainDateTimeMs: null }),
    ).toEqual([]);
  });

  it("names the recordings that run along at a point", () => {
    // Given V-02 at 8:22, while only the recorder runs
    expect(getConcurrentRecordings(VIEW.sources, VIDEO, 502_000).map(({ label }) => label)).toEqual(["A-01"]);
    // And none for a recording that is nowhere on the axis
    expect(getConcurrentRecordings(VIEW.sources, { ...VIDEO, startPlainDateTimeMs: null }, 502_000)).toEqual([]);
  });

  it("finds the same moment in another recording, never before its start", () => {
    const recorder = VIEW.sources.find((source) => source.label === "A-01")!;
    const startDifferenceMs = VIDEO.startPlainDateTimeMs! - recorder.startPlainDateTimeMs!;
    expect(getSameMomentAtMediaMs(VIDEO, recorder, 502_000)).toBe(502_000 + startDifferenceMs);
    expect(getSameMomentAtMediaMs(recorder, VIDEO, 0)).toBe(0);
  });
});

describe("the rows of the list of lines", () => {
  it("puts the own line last among rows at the very same point", () => {
    // Given an own line and a line of the recorder at the same second
    const transcriptListItems = getTranscriptListItems(
      [OWN_TRANSCRIPT_LINE],
      [],
      getExternalTranscriptItems(VIEW, VIDEO),
    );
    // Then the recorder's line is right before the recording's own line
    const ownTranscriptLineIndex = transcriptListItems.findIndex(
      (transcriptListItem) => transcriptListItem.kind === "ownTranscriptLine",
    );
    const rowBefore = transcriptListItems[ownTranscriptLineIndex - 1]!;
    expect(rowBefore.kind === "externalTranscriptItem" && rowBefore.externalTranscriptItem.kind).toBe(
      "externalTranscriptLine",
    );
  });

  it("tells each own line which line the project holds next, also for a line on its way", () => {
    // Given two lines of the project and one typed a moment ago between them
    const first = createTranscriptLine("v2", "first", getSessionPlainDateTimeMs(10, 35));
    const second = createTranscriptLine("v2", "second", getSessionPlainDateTimeMs(10, 37));
    const beingCreated = createTranscriptLine("v2", "being-created", getSessionPlainDateTimeMs(10, 36));
    // When the rows are built
    const transcriptListItems = getTranscriptListItems([first, second], [beingCreated], []);
    // Then they stand by time, and each knows the next line of the project
    expect(
      transcriptListItems.map((transcriptListItem) =>
        transcriptListItem.kind === "ownTranscriptLine"
          ? [
              transcriptListItem.transcriptLine.id,
              transcriptListItem.isBeingCreated,
              transcriptListItem.nextTranscriptLine?.id ?? null,
            ]
          : null,
      ),
    ).toEqual([
      ["first", false, "second"],
      ["being-created", true, "second"],
      ["second", false, null],
    ]);
  });
});

function createTranscriptLine(sourceId: string, transcriptLineId: string, plainDateTimeMs: number): TranscriptLineView {
  const atMediaMs = plainDateTimeMs - getSource(sourceId).startPlainDateTimeMs!;
  return {
    id: transcriptLineId,
    sourceId,
    atMediaMs,
    plainDateTimeMs,
    speaker: "B1",
    text: transcriptLineId,
    isUnreadImport: false,
  };
}

function getSource(sourceId: string) {
  return TRANSCRIPTION_VIEW.sources.find((source) => source.id === sourceId)!;
}
