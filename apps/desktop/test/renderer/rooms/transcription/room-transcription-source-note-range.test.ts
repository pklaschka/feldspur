/**
 * Room “Transkription”: the time range of a work note (`model/sourceNoteRange.ts`): setting its ends by ear, its
 * words, and the order of the notes.
 */
import { describe, expect, it } from "vite-plus/test";
import {
  formatSourceNoteRange,
  getSourceNoteRangeWithEnd,
  getSourceNoteRangeWithStart,
  getSourceNotesOfRecording,
  WHOLE_FILE_RANGE,
} from "../../../../src/renderer/rooms/transcription/model/sourceNoteRange.ts";
import type { SourceNoteView } from "../../../../src/shared/api/index.ts";

const START_PLAIN_DATE_TIME_MS = Date.UTC(2026, 8, 14, 10, 33, 12);
const ON_AXIS = { startPlainDateTimeMs: START_PLAIN_DATE_TIME_MS };

describe("range of a note", () => {
  it("starts and ends where the playback stood, in whichever order that was", () => {
    // Given a start
    const point = getSourceNoteRangeWithStart(WHOLE_FILE_RANGE, 9_000);
    expect(point).toEqual({ fromMediaMs: 9_000, toMediaMs: null });
    // When the end is after it, before it, or on it Then the earlier point is the start, and the same point twice is a
    // single point
    expect(getSourceNoteRangeWithEnd(point, 12_000)).toEqual({ fromMediaMs: 9_000, toMediaMs: 12_000 });
    expect(getSourceNoteRangeWithEnd(point, 4_000)).toEqual({ fromMediaMs: 4_000, toMediaMs: 9_000 });
    expect(getSourceNoteRangeWithEnd(point, 9_000)).toEqual({ fromMediaMs: 9_000, toMediaMs: null });
    // And a start that is set again after the end swaps places with it
    expect(getSourceNoteRangeWithStart({ fromMediaMs: 1_000, toMediaMs: 5_000 }, 8_000)).toEqual({
      fromMediaMs: 5_000,
      toMediaMs: 8_000,
    });
  });

  it.each`
    source                            | fromMediaMs | toMediaMs  | from          | to
    ${ON_AXIS}                        | ${840_000}  | ${1.14e6}  | ${"10:47"}    | ${"10:52"}
    ${ON_AXIS}                        | ${840_000}  | ${null}    | ${"10:47"}    | ${null}
    ${ON_AXIS}                        | ${840_000}  | ${850_000} | ${"10:47:12"} | ${"10:47:22"}
    ${{ startPlainDateTimeMs: null }} | ${502_000}  | ${550_000} | ${"8:22"}     | ${"9:10"}
    ${ON_AXIS}                        | ${null}     | ${null}    | ${null}       | ${null}
  `("reads $from – $to", ({ source, fromMediaMs, toMediaMs, from, to }) => {
    expect(formatSourceNoteRange(source, { fromMediaMs, toMediaMs })).toEqual({ from, to });
  });

  it("puts the notes of a recording by their start, those on the whole file last, done or not", () => {
    // Given notes in the order they were written
    const createSourceNote = (id: string, fromMediaMs: number | null, more: Partial<SourceNoteView> = {}) => ({
      id,
      sourceId: "v2",
      fromMediaMs,
      toMediaMs: null,
      text: id,
      done: false,
      ...more,
    });
    const sourceNotes = [
      createSourceNote("whole", null),
      createSourceNote("late", 9_000),
      createSourceNote("other", 0, { sourceId: "a1" }),
      createSourceNote("early", 0, { done: true }),
    ];
    // Then
    expect(getSourceNotesOfRecording(sourceNotes, "v2").map((sourceNote) => sourceNote.id)).toEqual([
      "early",
      "late",
      "whole",
    ]);
  });
});
