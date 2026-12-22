/**
 * The lines of an open recording in the room “Transkription”: the bar with label and count,
 * the list, the row for a new line and the key bar. The props are the contract with the room.
 */
import { useLingui } from "@lingui/react/macro";
import { useEffect, useEffectEvent, useRef, useState, type ReactNode, type RefObject } from "react";
import type { SessionView, SourceView, TranscriptLineView } from "../../../../shared/api.ts";
import { useCommand } from "../../../commands/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../commands.ts";
import { UnreadImportBar } from "../import/UnreadImportBar.tsx";
import type { RecordingPlayer } from "../recording/recordingPlayer.ts";
import { transcription, transcriptionSettings } from "../store.ts";
import { EmptyTranscriptMessage } from "./EmptyTranscriptMessage.tsx";
import {
  editTranscriptLine,
  finishTranscriptLineEdit,
  setShownRecordingOfTranscriptLines,
  showTranscriptLineEditor,
} from "./transcriptLineEdit.ts";
import { getTranscriptLinesOfRecording } from "./transcriptLines.ts";
import { NewTranscriptLineRow } from "./NewTranscriptLineRow.tsx";
import {
  getExternalTranscriptItems,
  getTranscriptListItems,
  type ExternalTranscriptItem,
} from "./externalTranscriptItems.ts";
import { TranscriptBar } from "./TranscriptBar.tsx";
import { TranscriptKeyBar } from "./TranscriptKeyBar.tsx";
import { TranscriptLineList } from "./TranscriptLineList.tsx";
import { TRANSCRIPT_LINE_ROW_ATTRIBUTE } from "./TranscriptLineRow.tsx";
import { findTranscriptLineWithRefusedEdit } from "./unsavedTranscriptLineEdits.ts";
import { useNewTranscriptLineCreation } from "./useNewTranscriptLineCreation.ts";
import styles from "./RecordingTranscriptPane.module.css";

/** Properties of `RecordingTranscriptPane`. */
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
  const { transcriptLinesBeingCreated, creationError, createTranscriptLine } = useNewTranscriptLineCreation(
    sessionId,
    source,
  );
  const lastCreatedTranscriptLineId = useLastCreatedTranscriptLineId(transcriptLinesBeingCreated);
  const transcriptLines = getTranscriptLinesOfRecording(sessionView.transcriptLines, source.id);
  const externalTranscriptItems = useShownExternalTranscriptItems(sessionView, source);
  const transcriptListItems = getTranscriptListItems(
    transcriptLines,
    transcriptLinesBeingCreated,
    externalTranscriptItems,
  );
  const transcriptLineCount = transcriptLines.length + transcriptLinesBeingCreated.length;
  useTranscriptLineStepping(transcriptRef, transcriptLines);
  useEditedTranscriptLineOfRecording(source.id, transcriptLines);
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
      <TranscriptBar
        sessionView={sessionView}
        source={source}
        player={player}
        transcriptLineCount={transcriptLineCount}
      />
      <UnreadImportBar
        transcriptLines={transcriptLines}
        onShowTranscriptLine={(transcriptLineId) => editTranscriptLine(transcriptLineId)}
      />
      <TranscriptLineList
        sessionId={sessionId}
        source={source}
        player={player}
        transcriptLines={transcriptLines}
        transcriptListItems={transcriptListItems}
        lastCreatedTranscriptLineId={lastCreatedTranscriptLineId}
      >
        {transcriptLineCount === 0 && <EmptyTranscriptMessage sourceId={source.id} />}
      </TranscriptLineList>
      <NewTranscriptLineRow
        source={source}
        player={player}
        onCreateTranscriptLine={createTranscriptLine}
        creationError={creationError}
      />
      <TranscriptKeyBar source={source} transcriptLines={transcriptLines} />
    </section>
  );
}

/**
 * What other tracks hold beside the lines: nothing while the switch is off or the recording is not on the time axis.
 */
function useShownExternalTranscriptItems(sessionView: SessionView, source: SourceView): ExternalTranscriptItem[] {
  const isShowingExternalTranscriptItems = transcriptionSettings.useValue(
    (settings) => settings.isShowingExternalTranscriptItems,
  );
  const isOnTimeAxis = source.startPlainDateTimeMs !== null;
  return isShowingExternalTranscriptItems && isOnTimeAxis ? getExternalTranscriptItems(sessionView, source) : [];
}

/** The id of the line typed last, also once it has reached the project; `null` before the first. */
function useLastCreatedTranscriptLineId(transcriptLinesBeingCreated: readonly TranscriptLineView[]): string | null {
  const [lastCreatedTranscriptLineId, setLastCreatedTranscriptLineId] = useState<string | null>(null);
  const newestTranscriptLineId = transcriptLinesBeingCreated.at(-1)?.id;
  if (newestTranscriptLineId !== undefined && newestTranscriptLineId !== lastCreatedTranscriptLineId)
    setLastCreatedTranscriptLineId(newestTranscriptLineId);
  return lastCreatedTranscriptLineId;
}

/**
 * Attaches “Vorige Zeile” and “Nächste Zeile” (Alt + ↑/↓) while the keyboard focus is in the transcript: from the row
 * for new lines up into the last line, from a line that is edited or has the focus to the one before or after, and
 * after the last one back into the row for new lines. Rows of other tracks are passed over: only the recording's own
 * lines are stepped through.
 */
function useTranscriptLineStepping(
  transcriptRef: RefObject<HTMLElement | null>,
  transcriptLines: readonly TranscriptLineView[],
): void {
  const getCurrentTranscriptLineIndex = () => {
    const currentTranscriptLineId =
      transcription.get().editedTranscriptLineId ??
      document.activeElement
        ?.closest(`[${TRANSCRIPT_LINE_ROW_ATTRIBUTE}]`)
        ?.getAttribute(TRANSCRIPT_LINE_ROW_ATTRIBUTE);
    return transcriptLines.findIndex((transcriptLine) => transcriptLine.id === currentTranscriptLineId);
  };
  const isFocusInTranscript = () => transcriptRef.current?.contains(document.activeElement) === true;
  useCommand(TRANSCRIPTION_COMMANDS.showPreviousTranscriptLine, () => {
    if (!isFocusInTranscript()) return;
    const currentTranscriptLineIndex = getCurrentTranscriptLineIndex();
    const previousTranscriptLine =
      currentTranscriptLineIndex === -1 ? transcriptLines.at(-1) : transcriptLines[currentTranscriptLineIndex - 1];
    if (previousTranscriptLine) editTranscriptLine(previousTranscriptLine.id);
  });
  useCommand(TRANSCRIPTION_COMMANDS.showNextTranscriptLine, () => {
    if (!isFocusInTranscript()) return;
    const currentTranscriptLineIndex = getCurrentTranscriptLineIndex();
    if (currentTranscriptLineIndex === -1) return;
    const nextTranscriptLine = transcriptLines[currentTranscriptLineIndex + 1];
    if (nextTranscriptLine) editTranscriptLine(nextTranscriptLine.id);
    else finishTranscriptLineEdit();
  });
}

/**
 * Keeps the room's note of which line is edited true to the open recording: leaving the recording stores and finishes
 * the edited line, and a line that is gone (deleted elsewhere, or by “Rückgängig”) is no longer edited. Otherwise Esc
 * would go on finishing a line nobody sees instead of playing. As the recording opens, a line whose text could not be
 * stored when it was left opens again with that text.
 */
function useEditedTranscriptLineOfRecording(sourceId: string, transcriptLines: readonly TranscriptLineView[]): void {
  // Syncs the edited line in the room's store with the lines the recording really has: a line that is gone (deleted,
  // undone) is no longer edited. Looked at only as the lines change, so a line that was just made (the second half of
  // a split) can be taken up before the list has it.
  useEffect(() => {
    const { editedTranscriptLineId } = transcription.get();
    if (
      editedTranscriptLineId !== null &&
      !transcriptLines.some((transcriptLine) => transcriptLine.id === editedTranscriptLineId)
    )
      showTranscriptLineEditor(null);
  }, [transcriptLines]);
  const openTranscriptLineWithRefusedEdit = useEffectEvent(() => {
    const transcriptLine = findTranscriptLineWithRefusedEdit(transcriptLines);
    if (transcriptLine) editTranscriptLine(transcriptLine.id);
  });
  // Syncs the edited line in the room's store with the recording being opened and left: a text that could not be
  // stored comes back as it opens; as it is left, the edited line is stored and no longer edited.
  useEffect(() => {
    setShownRecordingOfTranscriptLines(sourceId);
    openTranscriptLineWithRefusedEdit();
    return () => {
      editTranscriptLine(null);
      setShownRecordingOfTranscriptLines(null);
    };
  }, [sourceId]);
}
