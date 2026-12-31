/**
 * The lines of an open recording in the room “Transkription”: the bar with label and count, the list, the row for a new
 * line and the key bar.
 */
import { useLingui } from "@lingui/react/macro";
import { useRef, useState, type ReactNode } from "react";
import type { SessionView, SourceView, TranscriptLineView } from "../../../../shared/api.ts";
import { UnreadImportBar } from "../import/UnreadImportBar.tsx";
import { JumpOriginBar } from "../subject/JumpOriginBar.tsx";
import type { RecordingPlayer } from "../recording/recordingPlayer.ts";
import { transcriptionSettings } from "../store.ts";
import { EmptyRecordingTranscriptMessage } from "./EmptyRecordingTranscriptMessage.tsx";
import { editTranscriptLine } from "./editedTranscriptLine/transcriptLineEdit.ts";
import { getTranscriptLinesOfRecording } from "./transcriptLines.ts";
import { NewTranscriptLineRow } from "./newTranscriptLine/NewTranscriptLineRow.tsx";
import {
  getExternalTranscriptItems,
  getTranscriptListItems,
  type TranscriptListItem,
} from "./externalTranscriptItems.ts";
import { RecordingTranscriptBar } from "./RecordingTranscriptBar.tsx";
import { RecordingTranscriptKeyBar } from "./RecordingTranscriptKeyBar.tsx";
import { TranscriptLineList } from "./TranscriptLineList.tsx";
import { useEditedTranscriptLineOfRecording } from "./editedTranscriptLine/useEditedTranscriptLineOfRecording.ts";
import { useNewTranscriptLineCreation } from "./newTranscriptLine/useNewTranscriptLineCreation.ts";
import { useTranscriptLineStepping } from "./editedTranscriptLine/useTranscriptLineStepping.ts";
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
  const transcriptRef = useRef<HTMLElement>(null);
  const transcriptLines = getTranscriptLinesOfRecording(sessionView.transcriptLines, source.id);
  const { transcriptLinesBeingCreated, creationError, createTranscriptLine } = useNewTranscriptLineCreation(
    sessionView.session.id,
    source,
    transcriptLines,
  );
  const lastCreatedTranscriptLineId = useLastCreatedTranscriptLineId(transcriptLinesBeingCreated);
  const transcriptListItems = useTranscriptListItems(sessionView, source, transcriptLines, transcriptLinesBeingCreated);
  const shownTranscriptLines = getTranscriptLinesOfRecording(
    [...transcriptLines, ...transcriptLinesBeingCreated],
    source.id,
  );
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
      <RecordingTranscriptBar
        sessionView={sessionView}
        source={source}
        player={player}
        transcriptLineCount={shownTranscriptLines.length}
      />
      <JumpOriginBar sessionView={sessionView} />
      <UnreadImportBar
        transcriptLines={transcriptLines}
        onShowTranscriptLine={(transcriptLineId) => editTranscriptLine(transcriptLineId)}
      />
      <TranscriptLineList
        sessionId={sessionView.session.id}
        source={source}
        player={player}
        transcriptLines={transcriptLines}
        transcriptListItems={transcriptListItems}
        lastCreatedTranscriptLineId={lastCreatedTranscriptLineId}
      >
        {shownTranscriptLines.length === 0 && <EmptyRecordingTranscriptMessage sourceId={source.id} />}
      </TranscriptLineList>
      <NewTranscriptLineRow
        source={source}
        player={player}
        transcriptLines={shownTranscriptLines}
        onCreateTranscriptLine={createTranscriptLine}
        creationError={creationError}
      />
      <RecordingTranscriptKeyBar source={source} transcriptLines={transcriptLines} />
    </section>
  );
}

/**
 * The rows of the list: the recording's lines, those on their way, and between them what other tracks hold, unless the
 * switch is off or the recording is not on the time axis.
 */
function useTranscriptListItems(
  sessionView: SessionView,
  source: SourceView,
  transcriptLines: readonly TranscriptLineView[],
  transcriptLinesBeingCreated: readonly TranscriptLineView[],
): TranscriptListItem[] {
  const isShowingExternalTranscriptItems = transcriptionSettings.useValue(
    (settings) => settings.isShowingExternalTranscriptItems,
  );
  const isOnTimeAxis = source.startPlainDateTimeMs !== null;
  const externalTranscriptItems =
    isShowingExternalTranscriptItems && isOnTimeAxis ? getExternalTranscriptItems(sessionView, source) : [];
  return getTranscriptListItems(transcriptLines, transcriptLinesBeingCreated, externalTranscriptItems);
}

/** The id of the line typed last, also once it has reached the project; `null` before the first. */
function useLastCreatedTranscriptLineId(transcriptLinesBeingCreated: readonly TranscriptLineView[]): string | null {
  const [lastCreatedTranscriptLineId, setLastCreatedTranscriptLineId] = useState<string | null>(null);
  const newestTranscriptLineId = transcriptLinesBeingCreated.at(-1)?.id;
  if (newestTranscriptLineId !== undefined && newestTranscriptLineId !== lastCreatedTranscriptLineId)
    setLastCreatedTranscriptLineId(newestTranscriptLineId);
  return lastCreatedTranscriptLineId;
}
