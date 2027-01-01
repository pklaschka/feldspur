/**
 * What the waveform of the room “Transkription” marks besides the sound: a stroke per transcript line and a band per
 * work note that has a time range. Pure.
 */
import type { SessionView, SourceNoteView } from "../../../../../shared/api/index.ts";

/** What the waveform marks for one recording. */
export interface WaveformMarks {
  /** The points of the recording's transcript lines, in ms from the start of the file, in order. */
  transcriptLineAtMediaMsList: number[];
  noteBands: WaveformNoteBand[];
}

/** A work note as the waveform marks it. */
interface WaveformNoteBand {
  sourceNoteId: string;
  /** Where the note starts, in ms from the start of the file. */
  fromMediaMs: number;
  /** Where it ends; equal to the start for a note on one point, which is drawn as a diamond. */
  toMediaMs: number;
  /** Ticked off: drawn paler. */
  isDone: boolean;
  /** The note's text, shown when the pointer rests on the band. */
  text: string;
}

/** The marks of a recording: its lines and its notes with a time range (a note on the whole file has none). */
export function getWaveformMarks(
  sessionView: Pick<SessionView, "transcriptLines" | "sourceNotes">,
  sourceId: string,
): WaveformMarks {
  return {
    transcriptLineAtMediaMsList: sessionView.transcriptLines
      .filter((transcriptLine) => transcriptLine.sourceId === sourceId)
      .map((transcriptLine) => transcriptLine.atMediaMs)
      .toSorted((a, b) => a - b),
    noteBands: sessionView.sourceNotes.filter((sourceNote) => sourceNote.sourceId === sourceId).flatMap(toNoteBand),
  };
}

/** The marks inside the tiles the waveform holds; `tileIndices` are in order and at least one. */
export function getWaveformMarksInTiles(
  waveformMarks: WaveformMarks,
  tileIndices: readonly number[],
  waveformWindowDurationMs: number,
): WaveformMarks {
  return getWaveformMarksBetween(
    waveformMarks,
    tileIndices[0]! * waveformWindowDurationMs,
    (tileIndices.at(-1)! + 1) * waveformWindowDurationMs,
  );
}

/**
 * The marks within a stretch of the recording (a band is included when any part of it is within the stretch).
 *
 * @param fromMediaMs, toMediaMs The stretch, in ms from the start of the file.
 */
export function getWaveformMarksBetween(
  waveformMarks: WaveformMarks,
  fromMediaMs: number,
  toMediaMs: number,
): WaveformMarks {
  return {
    transcriptLineAtMediaMsList: waveformMarks.transcriptLineAtMediaMsList.filter(
      (atMediaMs) => atMediaMs >= fromMediaMs && atMediaMs <= toMediaMs,
    ),
    noteBands: waveformMarks.noteBands.filter(
      (noteBand) => noteBand.toMediaMs >= fromMediaMs && noteBand.fromMediaMs <= toMediaMs,
    ),
  };
}

function toNoteBand(sourceNote: SourceNoteView): WaveformNoteBand[] {
  return sourceNote.fromMediaMs === null
    ? []
    : [
        {
          sourceNoteId: sourceNote.id,
          fromMediaMs: sourceNote.fromMediaMs,
          toMediaMs: Math.max(sourceNote.fromMediaMs, sourceNote.toMediaMs ?? sourceNote.fromMediaMs),
          isDone: sourceNote.done,
          text: sourceNote.text,
        },
      ];
}
