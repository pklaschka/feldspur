import { useLingui } from "@lingui/react/macro";
import { memo, useEffect, useRef, type MouseEvent } from "react";
import type { SourceView, TranscriptLineView } from "../../../../../shared/api.ts";
import { useErrorToast } from "../../../../errors/index.ts";
import { Icon } from "../../../../ui/index.ts";
import {
  TRANSCRIPT_LINE_ROW_ATTRIBUTE,
  TRANSCRIPT_LINE_TEXT_ATTRIBUTE,
  SET_TRANSCRIPT_LINE_TIME_TO_POSITION_ATTRIBUTE,
} from "../../textFields/focusTargets.ts";
import type { RecordingPlayer } from "../../recording/recordingPlayer.ts";
import { RecordingPointTime } from "../../subject/RecordingPointTime.tsx";
import { SearchedText, useIsPlaceHighlighted, useSearchQueryAt } from "../../textFields/SearchedText.tsx";
import { transcription } from "../../store.ts";
import { editTranscriptLine, keepTranscriptLineInWorkOnPress } from "./transcriptLineEdit.ts";
import { formatTranscriptLineTime } from "../transcriptLines.ts";
import { TranscriptLineEditor } from "./TranscriptLineEditor.tsx";
import { getTranscriptLineTooltipProps } from "./TranscriptLineTooltips.tsx";
import { useTranscriptLineWithEditOnItsWay } from "./unsavedTranscriptLineEdits.ts";
import { useTranscriptLineChangeFunction } from "./useTranscriptLineChangeFunction.ts";
import styles from "./TranscriptLineRow.module.css";

/** Properties of `TranscriptLineRow`. All compare by `===` from one drawing to the next, so `memo` holds. */
export interface TranscriptLineRowProps {
  sessionId: string;
  /** The open recording. */
  source: SourceView;
  transcriptLine: TranscriptLineView;
  player: RecordingPlayer;
  /** Id of the recording's next line, which Enter on the edited line moves on to; `null` after the last. */
  nextTranscriptLineId: string | null;
  /** Time mark of the recording's next line, in ms from the start of the file; `null` after the last. */
  nextAtMediaMs: number | null;
  /** The line was typed a moment ago and is on its way into the project: shown, not to be changed yet. */
  isBeingCreated: boolean;
  /** The `tooltipIdPrefix` of the list's `TranscriptLineTooltips`, which the row's controls name as their tooltips. */
  tooltipIdPrefix: string;
  /** “Zeit hierher” on the closed line: sets its time mark to the point heard. */
  onSetTranscriptLineTimeToPosition: (transcriptLineId: string) => void;
}

/**
 * One line of the open recording in the list of lines: its time (a button that moves the playback there, without
 * starting it), “Zeit hierher” beside it while the pointer or the focus is in the row, who speaks, and the text. A
 * click on the text, or Enter on it, takes the line up for editing with the text cursor where the click was; the row
 * then shows its fields and buttons (`TranscriptLineEditor`). An imported line that is not read yet carries a stripe at
 * its left edge, a button that marks it as read. Reads from the room's store itself whether it is the one edited or
 * pointed out, and stands in `memo`: with thousands of lines only the rows concerned redraw.
 */
export const TranscriptLineRow = memo(function TranscriptLineRow(props: TranscriptLineRowProps) {
  const { transcriptLine, source, player } = props;
  const shownTranscriptLine = useTranscriptLineWithEditOnItsWay(transcriptLine);
  const isEdited = transcription.useValue((state) => state.editedTranscriptLineId === transcriptLine.id);
  const isHighlighted = useIsPlaceHighlighted({ kind: "transcriptLine", transcriptLineId: transcriptLine.id });
  const rowRef = useRef<HTMLLIElement>(null);
  const transcriptLineTime = formatTranscriptLineTime(source, transcriptLine.atMediaMs);
  // Syncs the scroll position of the list with the highlight in the store: a line a jump led to (a search hit) rolls
  // to the middle. The edited line stays in view when “Zeit hierher” moves it to another place.
  useEffect(() => {
    if (isHighlighted) rowRef.current?.scrollIntoView({ block: "center" });
    else if (isEdited) rowRef.current?.scrollIntoView({ block: "nearest" });
  }, [isHighlighted, isEdited, transcriptLine.atMediaMs]);
  return (
    <li
      ref={rowRef}
      className={styles.transcriptLineRow}
      {...{ [TRANSCRIPT_LINE_ROW_ATTRIBUTE]: transcriptLine.id }}
      data-edited={isEdited || undefined}
      data-highlighted={isHighlighted || undefined}
      data-being-created={props.isBeingCreated || undefined}
      aria-label={
        shownTranscriptLine.speaker
          ? `${transcriptLineTime}, ${shownTranscriptLine.speaker}: ${shownTranscriptLine.text}`
          : `${transcriptLineTime}, ${shownTranscriptLine.text}`
      }
    >
      {transcriptLine.isUnreadImport && (
        <UnreadImportMark
          sessionId={props.sessionId}
          transcriptLineId={transcriptLine.id}
          tooltipIdPrefix={props.tooltipIdPrefix}
        />
      )}
      <TranscriptLineTimeButton
        source={source}
        transcriptLineTime={transcriptLineTime}
        tooltipIdPrefix={props.tooltipIdPrefix}
        onSeek={() => player.seek(transcriptLine.atMediaMs)}
      />
      {isEdited ? (
        <TranscriptLineEditor
          sessionId={props.sessionId}
          source={source}
          transcriptLine={transcriptLine}
          player={player}
          nextTranscriptLineId={props.nextTranscriptLineId}
          nextAtMediaMs={props.nextAtMediaMs}
        />
      ) : (
        <ClosedTranscriptLine {...props} transcriptLine={shownTranscriptLine} transcriptLineTime={transcriptLineTime} />
      )}
    </li>
  );
});

/**
 * The time in front of a line, a button: moves the playback to the line's point without starting it. Its tooltip is
 * the list's shared one.
 */
function TranscriptLineTimeButton(props: {
  source: SourceView;
  transcriptLineTime: string;
  tooltipIdPrefix: string;
  onSeek: () => void;
}) {
  return (
    <button
      type="button"
      className={styles.time}
      {...getTranscriptLineTooltipProps(props.tooltipIdPrefix, "seekToTranscriptLine")}
      onClick={props.onSeek}
    >
      <RecordingPointTime source={props.source}>{props.transcriptLineTime}</RecordingPointTime>
    </button>
  );
}

/**
 * The parts of a line that is not being edited, behind its time: “Zeit hierher”, who speaks, and the text, which takes
 * the line up.
 */
function ClosedTranscriptLine(props: TranscriptLineRowProps & { transcriptLineTime: string }) {
  const { transcriptLine } = props;
  const searchQuery = useSearchQueryAt({ kind: "transcriptLine", transcriptLineId: transcriptLine.id });
  return (
    <>
      {props.source.file !== "missing" && !props.isBeingCreated && (
        <SetTranscriptLineTimeToPositionButton
          transcriptLineTime={props.transcriptLineTime}
          tooltipIdPrefix={props.tooltipIdPrefix}
          onSetTranscriptLineTimeToPosition={() => props.onSetTranscriptLineTimeToPosition(transcriptLine.id)}
        />
      )}
      <b className={styles.speaker}>{transcriptLine.speaker}</b>
      <button
        type="button"
        className={styles.text}
        {...{ [TRANSCRIPT_LINE_TEXT_ATTRIBUTE]: transcriptLine.id }}
        disabled={props.isBeingCreated}
        onClick={(event) => editTranscriptLine(transcriptLine.id, findClickedCaretIndex(event))}
      >
        <SearchedText text={transcriptLine.text} searchQuery={searchQuery} />
      </button>
    </>
  );
}

/**
 * “Zeit hierher” on a closed line, an icon beside its time: sets the time mark to the point heard without taking the
 * line up. Pressing it while another line is in work leaves that one open. A plain button with the list's shared
 * tooltip, not `IconButton`: there are thousands of rows, and each `IconButton` brings a tooltip of its own.
 */
function SetTranscriptLineTimeToPositionButton(props: {
  transcriptLineTime: string;
  tooltipIdPrefix: string;
  onSetTranscriptLineTimeToPosition: () => void;
}) {
  const { t } = useLingui();
  const { transcriptLineTime } = props;
  return (
    <button
      type="button"
      className={styles.setTranscriptLineTimeToPosition}
      {...{ [SET_TRANSCRIPT_LINE_TIME_TO_POSITION_ATTRIBUTE]: "" }}
      aria-label={t({
        comment:
          "Name of the icon button beside the time of a transcript line that is not being edited: sets its time mark to the point of the recording heard right now; {transcriptLineTime}: the line's time so far, such as 10:40:25",
        message: `Zeit hierher, Zeile ${transcriptLineTime}`,
      })}
      {...getTranscriptLineTooltipProps(props.tooltipIdPrefix, "setTranscriptLineTimeToPosition")}
      onMouseDown={keepTranscriptLineInWorkOnPress}
      // The focus goes on to the next line: Enter held down would run through line after line.
      onKeyDown={(event) => event.repeat && event.preventDefault()}
      onClick={props.onSetTranscriptLineTimeToPosition}
    >
      <Icon name="clock" />
    </button>
  );
}

/**
 * The stripe at the left edge of an imported line that is not read yet: a button that marks the line as read, with the
 * list's shared tooltip. For screen readers the line says “importiert, noch nicht gelesen”.
 */
function UnreadImportMark(props: { sessionId: string; transcriptLineId: string; tooltipIdPrefix: string }) {
  const { t } = useLingui();
  const changeTranscriptLines = useTranscriptLineChangeFunction(props.sessionId);
  const showErrorToast = useErrorToast();
  return (
    <>
      <span data-visually-hidden>
        {t({
          comment: "Read out on a transcript line that came from an imported file and was not looked at yet",
          message: "importiert, noch nicht gelesen",
        })}
      </span>
      <button
        type="button"
        className={styles.unreadImportMark}
        aria-label={t({
          comment:
            "Name of the stripe at the left edge of an imported transcript line, a button: takes the mark “not read yet” off this line",
          message: "Als gelesen markieren",
        })}
        {...getTranscriptLineTooltipProps(props.tooltipIdPrefix, "markTranscriptLineRead")}
        onClick={() =>
          void changeTranscriptLines((platform) => platform.markTranscriptLinesRead([props.transcriptLineId])).catch(
            showErrorToast,
          )
        }
      />
    </>
  );
}

/** Where in a line's text a click landed, as an index into the text; `null` when the browser cannot say. */
function findClickedCaretIndex(event: MouseEvent<HTMLElement>): number | null {
  // A click by keyboard (Enter on the focused text) has no place: the cursor goes to the end.
  if (event.detail === 0) return null;
  const caretPosition = document.caretPositionFromPoint?.(event.clientX, event.clientY);
  return caretPosition && event.currentTarget.contains(caretPosition.offsetNode) ? caretPosition.offset : null;
}
