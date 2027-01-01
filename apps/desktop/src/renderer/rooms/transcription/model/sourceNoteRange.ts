/**
 * The time range a work note can carry (“Zeitspanne”): how it is set from two points heard, how it reads, and in which
 * order the notes of a recording are listed. Plain calculation, without React.
 */
import { toPlainTimeString } from "@feldspur/core/time";
import type { SourceNoteView, SourceView } from "../../../../shared/api/index.ts";
import { formatDurationDigits } from "../../../i18n/index.ts";
import { getPlainDateTimeMsAtMediaMs, toHourMinutePlainTimeString } from "../../../model/index.ts";

/**
 * Which part of a recording a note is about, in ms from the start of the file: `fromMediaMs` `null` for the whole
 * file, `toMediaMs` `null` for a single point.
 */
export type SourceNoteRange = Pick<SourceNoteView, "fromMediaMs" | "toMediaMs">;

/** The two ends of a range in words; `null` for an end that is not set. */
export interface SourceNoteRangeTexts {
  from: string | null;
  to: string | null;
}

/** The range of a note on the whole file. */
export const WHOLE_FILE_RANGE: SourceNoteRange = { fromMediaMs: null, toMediaMs: null };

/**
 * How the ends of a range read: as times of day (“10:47”) for a recording that has a place on the time axis, otherwise
 * as points in the file (“8:22”). A range within one minute is written with its seconds, as both ends would read the
 * same.
 */
export function formatSourceNoteRange(
  source: Pick<SourceView, "startPlainDateTimeMs">,
  { fromMediaMs, toMediaMs }: SourceNoteRange,
): SourceNoteRangeTexts {
  const format = (mediaMs: number | null, formatPlainTime: (plainDateTimeMs: number) => string) => {
    if (mediaMs === null) return null;
    const plainDateTimeMs = getPlainDateTimeMsAtMediaMs(source, mediaMs);
    return plainDateTimeMs === null ? formatDurationDigits(mediaMs) : formatPlainTime(plainDateTimeMs);
  };
  const from = format(fromMediaMs, toHourMinutePlainTimeString);
  const to = format(toMediaMs, toHourMinutePlainTimeString);
  if (from === null || from !== to) return { from, to };
  return { from: format(fromMediaMs, toPlainTimeString), to: format(toMediaMs, toPlainTimeString) };
}

/** “Von: hier”: the range with this point as its start; if its end is before this point, the two are swapped. */
export function getSourceNoteRangeWithStart(sourceNoteRange: SourceNoteRange, atMediaMs: number): SourceNoteRange {
  return sourceNoteRange.toMediaMs === null
    ? { fromMediaMs: atMediaMs, toMediaMs: null }
    : createSourceNoteRange(atMediaMs, sourceNoteRange.toMediaMs);
}

/**
 * “Bis: hier”: the range with this point as its end; if its start is after this point, the two are swapped. Without a
 * start the point becomes the start.
 */
export function getSourceNoteRangeWithEnd(sourceNoteRange: SourceNoteRange, atMediaMs: number): SourceNoteRange {
  return sourceNoteRange.fromMediaMs === null
    ? { fromMediaMs: atMediaMs, toMediaMs: null }
    : createSourceNoteRange(sourceNoteRange.fromMediaMs, atMediaMs);
}

/**
 * The notes of one recording as the column shows them: those with a range by its start, then those on the whole file.
 * A note that is done stays in its place.
 */
export function getSourceNotesOfRecording(sourceNotes: readonly SourceNoteView[], sourceId: string): SourceNoteView[] {
  const getOrder = (sourceNote: SourceNoteView) => sourceNote.fromMediaMs ?? Number.MAX_SAFE_INTEGER;
  return sourceNotes
    .filter((sourceNote) => sourceNote.sourceId === sourceId)
    .toSorted((a, b) => getOrder(a) - getOrder(b));
}

/** A range between two points in either order; the same point twice is a single point. */
function createSourceNoteRange(oneMediaMs: number, otherMediaMs: number): SourceNoteRange {
  if (oneMediaMs === otherMediaMs) return { fromMediaMs: oneMediaMs, toMediaMs: null };
  return { fromMediaMs: Math.min(oneMediaMs, otherMediaMs), toMediaMs: Math.max(oneMediaMs, otherMediaMs) };
}
