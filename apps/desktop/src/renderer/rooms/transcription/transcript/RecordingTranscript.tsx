/**
 * The lines of an open recording in the room “Transkription”. Placeholder of package C (Stufe 6): the props are the
 * contract, the content follows.
 */
import type { ReactNode } from "react";
import type { SessionView, SourceView } from "../../../../shared/api.ts";
import type { RecordingPlayer } from "../recording/recordingPlayer.ts";

/** Properties of `RecordingTranscript`: fixed for Stufe 6, the room hands exactly these. */
export interface RecordingTranscriptProps {
  sessionView: SessionView;
  /** The open recording, into which is written whatever sound is heard. */
  source: SourceView;
  /** Its player. */
  player: RecordingPlayer;
}

/**
 * The transcript of the open recording (right of the playback column, the rest of the width): a bar with label, number
 * of lines and “Andere Spuren zeigen”, the list of lines aligned to the bottom, the row for a new line and the key bar.
 * It attaches the room's commands on lines.
 */
export function RecordingTranscript(_props: RecordingTranscriptProps): ReactNode {
  return null;
}
