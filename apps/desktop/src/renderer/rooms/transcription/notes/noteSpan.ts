/**
 * The span of time a work note can carry (“Zeitspanne”): how it is set from two points heard, how it reads, and in
 * which order the notes of a recording stand. Plain calculation, without React.
 */
import { toPlainTimeString } from "@feldspur/core/time";
import type { SourceNoteView, SourceView } from "../../../../shared/api.ts";
import { formatDurationDigits } from "../../../i18n/index.ts";
import { getPlainDateTimeMsAtMediaMs, toHourMinutePlainTimeString } from "../../../session/index.ts";

/**
 * Which part of a recording a note is about, in ms from the start of the file: `fromMediaMs` `null` for the whole
 * file, `toMediaMs` `null` for a single point.
 */
export type NoteSpan = Pick<SourceNoteView, "fromMediaMs" | "toMediaMs">;

/** The span of a note on the whole file. */
export const WHOLE_FILE_SPAN: NoteSpan = { fromMediaMs: null, toMediaMs: null };

/** A span between two points in either order; the same point twice is a single point. */
function createNoteSpan(oneMediaMs: number, otherMediaMs: number): NoteSpan {
  if (oneMediaMs === otherMediaMs) return { fromMediaMs: oneMediaMs, toMediaMs: null };
  return { fromMediaMs: Math.min(oneMediaMs, otherMediaMs), toMediaMs: Math.max(oneMediaMs, otherMediaMs) };
}

/** “Von: hier”: the span starts at this point; if its end lies before it, the two change places. */
export function setNoteSpanStart(noteSpan: NoteSpan, atMediaMs: number): NoteSpan {
  return noteSpan.toMediaMs === null
    ? { fromMediaMs: atMediaMs, toMediaMs: null }
    : createNoteSpan(atMediaMs, noteSpan.toMediaMs);
}

/** “Bis: hier”: the span ends at this point; if its start lies after it, the two change places. */
export function setNoteSpanEnd(noteSpan: NoteSpan, atMediaMs: number): NoteSpan {
  return noteSpan.fromMediaMs === null
    ? { fromMediaMs: atMediaMs, toMediaMs: null }
    : createNoteSpan(noteSpan.fromMediaMs, atMediaMs);
}

/** The two ends of a span in words; `null` for an end that is not set. */
export interface NoteSpanTexts {
  from: string | null;
  to: string | null;
}

/**
 * How the ends of a span read: as times of day (“10:47”) for a recording that lies on the time axis, otherwise as
 * points in the file (“8:22”). A span within one minute is written with its seconds, as both ends would read the same.
 */
export function formatNoteSpanEnds(
  source: Pick<SourceView, "startPlainDateTimeMs">,
  { fromMediaMs, toMediaMs }: NoteSpan,
): NoteSpanTexts {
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

/**
 * The notes of one recording as the column shows them: those with a span by its start, then those on the whole file.
 * A note that is done stays in its place.
 */
export function getNotesOfSource(notes: readonly SourceNoteView[], sourceId: string): SourceNoteView[] {
  const getOrder = (note: SourceNoteView) => note.fromMediaMs ?? Number.MAX_SAFE_INTEGER;
  return notes.filter((note) => note.sourceId === sourceId).toSorted((a, b) => getOrder(a) - getOrder(b));
}
