import { useEffect, useRef } from "react";
import { transcription } from "../store.ts";
import { getNewTranscriptLineAtMediaMs } from "../recordingTranscript/newTranscriptLine/newTranscriptLineTime.ts";
import type { RecordingPlayer } from "./recordingPlayer.ts";
import styles from "./NewTranscriptLineMark.module.css";

/** Properties of `NewTranscriptLineMark`. */
export interface NewTranscriptLineMarkProps {
  /** The open recording's id. */
  sourceId: string;
  player: RecordingPlayer;
  /** The time marks of the recording's lines, in ms from the start of the file, in order. */
  transcriptLineAtMediaMsList: readonly number[];
  /** How much time the waveform shows, in ms. */
  waveformWindowDurationMs: number;
}

/**
 * The mark in the waveform where the line in the row at the bottom will begin: a moment behind the mark of the playback
 * while nothing is typed, and standing still in the sound from the first character on; none while a line that is there
 * already is edited. It follows the same rule as the
 * time shown in that row (`getNewTranscriptLineAtMediaMs`), which is what a screen reader gets.
 */
export function NewTranscriptLineMark(props: NewTranscriptLineMarkProps) {
  const { sourceId, player, transcriptLineAtMediaMsList, waveformWindowDurationMs } = props;
  const settledAtMediaMs = transcription.useValue(
    (state) => state.newTranscriptLineDraftBySourceId[sourceId]?.atMediaMs ?? null,
  );
  // While a line is edited, Enter creates none.
  const isEditingTranscriptLine = transcription.useValue((state) => state.editedTranscriptLineId !== null);
  const markRef = useRef<HTMLElement>(null);
  // Syncs the mark's place with the player's point, which lives outside React and changes up to 60 times a second.
  useEffect(() => {
    const transcriptLines = transcriptLineAtMediaMsList.map((atMediaMs) => ({ atMediaMs }));
    const writePlace = () => {
      const atMediaMs = settledAtMediaMs ?? getNewTranscriptLineAtMediaMs(player.getSnapshot(), transcriptLines);
      markRef.current?.style.setProperty("--mark-start-tiles", String(atMediaMs / waveformWindowDurationMs));
    };
    writePlace();
    return player.subscribe(writePlace);
  }, [player, settledAtMediaMs, transcriptLineAtMediaMsList, waveformWindowDurationMs]);
  return (
    <i
      hidden={isEditingTranscriptLine}
      ref={markRef}
      className={styles.newTranscriptLineMark}
      data-settled={settledAtMediaMs !== null || undefined}
      aria-hidden="true"
    />
  );
}
