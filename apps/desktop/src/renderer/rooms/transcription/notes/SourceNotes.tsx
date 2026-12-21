/**
 * Work notes on the open recording in the room “Transkription”. Placeholder of package E (Stufe 6): the props are
 * the contract, the content follows.
 */
import type { ReactNode } from "react";
import type { SessionView, SourceView } from "../../../../shared/api.ts";
import type { RecordingPlayer } from "../recording/recordingPlayer.ts";

/** Properties of `SourceNotes`: fixed for Stufe 6, the room hands exactly these. */
export interface SourceNotesProps {
  sessionView: SessionView;
  /** The recording whose notes are shown. */
  source: SourceView;
  /** Its player, for “Von: hier” and jumping to a note's span. */
  player: RecordingPlayer;
}

/**
 * “Notizen zur Datei” in the playback column: the notes of the recording with their checkboxes, and the link that adds
 * one, with a span of time if wished. Opens the new note the store asks for (`newNoteRequestSourceId`) and points out
 * the note the store highlights.
 */
export function SourceNotes(_props: SourceNotesProps): ReactNode {
  return null;
}
