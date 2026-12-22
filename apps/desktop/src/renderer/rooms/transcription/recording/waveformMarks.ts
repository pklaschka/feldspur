/**
 * What the waveform of the room “Transkription” marks besides the sound: a stroke per transcript line and a band per
 * work note that has a span of time. Pure.
 */
import type { SessionView, SourceNoteView } from "../../../../shared/api.ts";

/** A work note as the waveform marks it. */
export interface WaveformNoteBand {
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

/** What the waveform marks for one recording. */
export interface WaveformMarks {
  /** The points of the recording's transcript lines, in ms from the start of the file, in order. */
  lineAtMediaMsList: number[];
  noteBands: WaveformNoteBand[];
}

const toNoteBand = (sourceNote: SourceNoteView): WaveformNoteBand[] =>
  sourceNote.fromMediaMs === null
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

/** The marks of a recording: its lines and its notes with a span of time (a note on the whole file has none). */
export function getWaveformMarks(
  sessionView: Pick<SessionView, "transcript" | "notes">,
  sourceId: string,
): WaveformMarks {
  return {
    lineAtMediaMsList: sessionView.transcript
      .filter((line) => line.sourceId === sourceId)
      .map((line) => line.atMediaMs)
      .toSorted((a, b) => a - b),
    noteBands: sessionView.notes.filter((sourceNote) => sourceNote.sourceId === sourceId).flatMap(toNoteBand),
  };
}

/**
 * The marks that lie in a stretch of the recording (a band counts when any part of it does).
 *
 * @param fromMediaMs, toMediaMs The stretch, in ms from the start of the file.
 */
export function getWaveformMarksBetween(
  waveformMarks: WaveformMarks,
  fromMediaMs: number,
  toMediaMs: number,
): WaveformMarks {
  return {
    lineAtMediaMsList: waveformMarks.lineAtMediaMsList.filter(
      (atMediaMs) => atMediaMs >= fromMediaMs && atMediaMs <= toMediaMs,
    ),
    noteBands: waveformMarks.noteBands.filter(
      (noteBand) => noteBand.toMediaMs >= fromMediaMs && noteBand.fromMediaMs <= toMediaMs,
    ),
  };
}
