/**
 * Playback column of an open recording in the room “Transkription”. Placeholder of package B (Stufe 6): the props are
 * the contract, the content follows.
 */
import type { ReactNode } from "react";
import type { SessionView, SourceView } from "../../../../shared/api.ts";
import { SourceNotes } from "../notes/SourceNotes.tsx";
import type { RecordingPlayer } from "./recordingPlayer.ts";

/** Properties of `RecordingPane`: fixed for Stufe 6, the room hands exactly these. */
export interface RecordingPaneProps {
  sessionView: SessionView;
  /** The open recording. */
  source: SourceView;
  /** Its player. */
  player: RecordingPlayer;
}

/**
 * The playback column of the open recording (380 px, left of the lines): head with label, file name and device, the
 * picture with the mark of time and point, “Ausschnitt” and “Leises anheben”, the waveform, “Abspielen”, “− 5 s”,
 * “+ 5 s”, “Tempo”, “Ton hören von”, then the notes on the file (`SourceNotes`) and “Transkript importieren…”. It
 * attaches the room's playback commands.
 */
export function RecordingPane(props: RecordingPaneProps): ReactNode {
  return <SourceNotes sessionView={props.sessionView} source={props.source} player={props.player} />;
}
