/**
 * What is written about the session's recordings, in its view (`view.ts`): the transcript lines, each placed on the
 * timeline once its file is (`TranscriptView`), and the work notes on the files (`SourceNoteView`).
 */
import type { SourceNoteView, TranscriptView } from "../shared/api.ts";
import type { SessionViewBasis } from "./view-basis.ts";

/** The transcript of all audio and video files, each line with its point on the timeline. */
export function getTranscriptViews(basis: SessionViewBasis): TranscriptView[] {
  return basis.store.listTranscript(basis.sessionId).map((line) => {
    const placement = basis.resolvedTimeline.placements.get(line.sourceId);
    return {
      id: line.id,
      sourceId: line.sourceId,
      atMediaMs: line.atMediaMs,
      plainDateTimeMs: placement ? placement.startPlainDateTimeMs + line.atMediaMs : null,
      speaker: line.speaker,
      text: line.text,
      isUnreadImport: line.isUnreadImport,
    };
  });
}

/** The work notes on the session's files. */
export function getSourceNoteViews(basis: SessionViewBasis): SourceNoteView[] {
  return basis.store.listSourceNotes(basis.sessionId).map((note) => ({
    id: note.id,
    sourceId: note.sourceId,
    fromMediaMs: note.fromMediaMs,
    toMediaMs: note.toMediaMs,
    text: note.text,
    done: note.done,
  }));
}
