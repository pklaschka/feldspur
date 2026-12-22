/**
 * The lines of an open recording in the room “Transkription” (package C of Stufe 6): the bar with label and count,
 * the list, the row for a new line and the key bar. The props are the contract with the room.
 */
import { useLingui } from "@lingui/react/macro";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import type { SessionView, SourceView, TranscriptView } from "../../../../shared/api.ts";
import { useCommand } from "../../../commands/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../commands.ts";
import { UnreadImportBar } from "../import/UnreadImportBar.tsx";
import type { RecordingPlayer } from "../recording/recordingPlayer.ts";
import { transcription, transcriptionSettings } from "../store.ts";
import { EmptyTranscriptMessage } from "./EmptyTranscriptMessage.tsx";
import { editLine, finishLineEdit, showLineEditor } from "./lineEdit.ts";
import { getLinesOfRecording } from "./lines.ts";
import { NewLineRow } from "./NewLineRow.tsx";
import { getExternalTranscriptItems, getTranscriptListItems } from "./externalTranscriptItems.ts";
import { TranscriptBar } from "./TranscriptBar.tsx";
import { TranscriptKeyBar } from "./TranscriptKeyBar.tsx";
import { TranscriptLineList } from "./TranscriptLineList.tsx";
import { useNewLineCreation } from "./useNewLineCreation.ts";
import styles from "./RecordingTranscriptPane.module.css";

/** Properties of `RecordingTranscriptPane`: fixed for Stufe 6, the room hands exactly these. */
export interface RecordingTranscriptPaneProps {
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
export function RecordingTranscriptPane(props: RecordingTranscriptPaneProps): ReactNode {
  // One per recording: drafts of fields, lines on their way and the scroll position belong to the recording.
  return <OpenRecordingTranscriptPane key={props.source.id} {...props} />;
}

function OpenRecordingTranscriptPane({ sessionView, source, player }: RecordingTranscriptPaneProps) {
  const { t } = useLingui();
  const sessionId = sessionView.session.id;
  const transcriptRef = useRef<HTMLElement>(null);
  const isShowingExternalTranscriptItems = transcriptionSettings.useValue(
    (settings) => settings.isShowingExternalTranscriptItems,
  );
  const { linesBeingCreated, creationError, createLine } = useNewLineCreation(sessionId, source);
  const [lastCreatedLineId, setLastCreatedLineId] = useState<string | null>(null);
  const lines = getLinesOfRecording(sessionView.transcript, source.id);
  const isOnTimeAxis = source.startPlainDateTimeMs !== null;
  const externalTranscriptItems =
    isShowingExternalTranscriptItems && isOnTimeAxis ? getExternalTranscriptItems(sessionView, source) : [];
  const transcriptListItems = getTranscriptListItems(lines, linesBeingCreated, externalTranscriptItems);
  const lineCount = lines.length + linesBeingCreated.length;
  useLineStepping(transcriptRef, lines);
  useEditedLineOfRecording(lines);
  if (linesBeingCreated.length > 0 && linesBeingCreated.at(-1)!.id !== lastCreatedLineId)
    setLastCreatedLineId(linesBeingCreated.at(-1)!.id);
  return (
    <section
      ref={transcriptRef}
      className={styles.recordingTranscriptPane}
      aria-label={t({
        context: "column of the lines of a recording",
        comment:
          "Name of the column of the room “Transkription” with the transcript lines of the open recording, read out only",
        message: "Mitschrift",
      })}
    >
      <TranscriptBar sessionView={sessionView} source={source} player={player} lineCount={lineCount} />
      <UnreadImportBar lines={lines} onShowLine={(lineId) => editLine(lineId)} />
      <TranscriptLineList
        sessionId={sessionId}
        source={source}
        player={player}
        lines={lines}
        transcriptListItems={transcriptListItems}
        lastCreatedLineId={lastCreatedLineId}
      >
        {lineCount === 0 && <EmptyTranscriptMessage sourceId={source.id} />}
      </TranscriptLineList>
      <NewLineRow source={source} player={player} onCreateLine={createLine} creationError={creationError} />
      <TranscriptKeyBar source={source} lines={lines} />
    </section>
  );
}

/**
 * Attaches “Vorige Zeile” and “Nächste Zeile” (Alt + ↑/↓) while the keyboard focus is in the transcript: from the row
 * for new lines up into the last line, from an edited line to the one before or after, and after the last one back
 * into the row for new lines. Rows of other tracks are passed over: only the recording's own lines are stepped
 * through.
 */
function useLineStepping(transcriptRef: RefObject<HTMLElement | null>, lines: readonly TranscriptView[]): void {
  const getEditedLineIndex = () => lines.findIndex((line) => line.id === transcription.get().editedLineId);
  const isFocusInTranscript = () => transcriptRef.current?.contains(document.activeElement) === true;
  useCommand(TRANSCRIPTION_COMMANDS.showPreviousLine, () => {
    if (!isFocusInTranscript()) return;
    const editedLineIndex = getEditedLineIndex();
    const previousLine = editedLineIndex === -1 ? lines.at(-1) : lines[editedLineIndex - 1];
    if (previousLine) editLine(previousLine.id);
  });
  useCommand(TRANSCRIPTION_COMMANDS.showNextLine, () => {
    if (!isFocusInTranscript()) return;
    const editedLineIndex = getEditedLineIndex();
    if (editedLineIndex === -1) return;
    const nextLine = lines[editedLineIndex + 1];
    if (nextLine) editLine(nextLine.id);
    else finishLineEdit();
  });
}

/**
 * Keeps the room's note of which line is edited true to the open recording: leaving the recording stores and finishes
 * the edited line, and a line that is gone (deleted elsewhere, or by “Rückgängig”) is no longer edited. Otherwise Esc
 * would go on finishing a line nobody sees instead of playing.
 */
function useEditedLineOfRecording(lines: readonly TranscriptView[]): void {
  // Syncs the edited line in the room's store with the lines the recording really has: a line that is gone (deleted,
  // undone) is no longer edited. Looked at only as the lines change, so a line that was just made (the second half of
  // a split) can be taken up before the list has it.
  useEffect(() => {
    const { editedLineId } = transcription.get();
    if (editedLineId !== null && !lines.some((line) => line.id === editedLineId)) showLineEditor(null);
  }, [lines]);
  // Syncs the edited line in the room's store with the recording being left: it is stored and no longer edited.
  useEffect(() => () => editLine(null), []);
}
