/**
 * What is written about the session's recordings, in its view (`view.ts`): the transcript lines, each placed on the
 * timeline once its file is (`TranscriptLineView`), and the work notes on the files (`SourceNoteView`).
 */
import type { SourceNoteView, TranscriptLineView } from "../../shared/api/index.ts";
import type { SessionViewBasis } from "./view-basis.ts";

/** The transcript of all audio and video files, each line with its point on the timeline. */
export function getTranscriptLineViews(basis: SessionViewBasis): TranscriptLineView[] {
  return basis.store.listTranscriptLines(basis.sessionId).map((transcriptLine) => {
    const placement = basis.resolvedTimeline.placements.get(transcriptLine.sourceId);
    return {
      id: transcriptLine.id,
      sourceId: transcriptLine.sourceId,
      atMediaMs: transcriptLine.atMediaMs,
      plainDateTimeMs: placement ? placement.startPlainDateTimeMs + transcriptLine.atMediaMs : null,
      speaker: transcriptLine.speaker,
      text: transcriptLine.text,
      isUnreadImport: transcriptLine.isUnreadImport,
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
