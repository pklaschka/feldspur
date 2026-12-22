import { useLingui } from "@lingui/react/macro";
import { memo, useEffect, useRef, type MouseEvent } from "react";
import type { SourceView, TranscriptView } from "../../../../shared/api.ts";
import { useErrorToast } from "../../../errors/index.ts";
import { LINE_TEXT_ATTRIBUTE } from "../focusTargets.ts";
import type { RecordingPlayer } from "../recording/recordingPlayer.ts";
import { transcription } from "../store.ts";
import { editLine } from "./lineEdit.ts";
import { formatLineTime } from "./lines.ts";
import { TranscriptLineEditor } from "./TranscriptLineEditor.tsx";
import { useLineChangeFunction } from "./useLineChangeFunction.ts";
import styles from "./TranscriptLineRow.module.css";

/** Marks each own line in the list by its id: the list finds the line heard right now by it. */
export const LINE_ROW_ATTRIBUTE = "data-line-row";

/** Properties of `TranscriptLineRow`. All compare by `===` from one drawing to the next, so `memo` holds. */
export interface TranscriptLineRowProps {
  sessionId: string;
  /** The open recording. */
  source: SourceView;
  line: TranscriptView;
  player: RecordingPlayer;
  /** Id of the recording's next line, which Enter on the edited line moves on to; `null` after the last. */
  nextLineId: string | null;
  /** Time mark of the recording's next line, in ms from the start of the file; `null` after the last. */
  nextAtMediaMs: number | null;
  /** The line was typed a moment ago and is on its way into the project: shown, not to be changed yet. */
  isBeingCreated: boolean;
}

/** Where in a line's text a click landed, as an index into the text; `null` when the browser cannot say. */
function findClickedCaretIndex(event: MouseEvent<HTMLElement>): number | null {
  // A click by keyboard (Enter on the focused text) has no place: the cursor goes to the end.
  if (event.detail === 0) return null;
  const caretPosition = document.caretPositionFromPoint?.(event.clientX, event.clientY);
  return caretPosition && event.currentTarget.contains(caretPosition.offsetNode) ? caretPosition.offset : null;
}

/**
 * One line of the open recording in the list of lines: its time (a button that moves the playback there, without
 * starting it), who speaks, and the text. A click on the text, or Enter on it, takes the line up for editing with the
 * text cursor where the click was; the row then shows its fields and buttons (`TranscriptLineEditor`). An imported
 * line that is not read yet carries a stripe at its left edge, a button that marks it as read. Reads from the room's
 * store itself whether it is the one edited or pointed out, and stands in `memo`: with thousands of lines only the rows
 * concerned redraw.
 */
export const TranscriptLineRow = memo(function TranscriptLineRow(props: TranscriptLineRowProps) {
  const { line, source, player } = props;
  const isEdited = transcription.useValue((state) => state.editedLineId === line.id);
  const isHighlighted = transcription.useValue(
    (state) => state.highlight?.kind === "line" && state.highlight.lineId === line.id,
  );
  const rowRef = useRef<HTMLLIElement>(null);
  const lineTime = formatLineTime(source, line.atMediaMs);
  // Syncs the scroll position of the list with the highlight in the store: a line a jump led to (a search hit) rolls
  // to the middle. The edited line stays in view when “Zeit hierher” moves it to another place.
  useEffect(() => {
    if (isHighlighted) rowRef.current?.scrollIntoView({ block: "center" });
    else if (isEdited) rowRef.current?.scrollIntoView({ block: "nearest" });
  }, [isHighlighted, isEdited, line.atMediaMs]);
  return (
    <li
      ref={rowRef}
      className={styles.transcriptLineRow}
      {...{ [LINE_ROW_ATTRIBUTE]: line.id }}
      data-edited={isEdited || undefined}
      data-highlighted={isHighlighted || undefined}
      data-being-created={props.isBeingCreated || undefined}
      aria-label={line.speaker ? `${lineTime}, ${line.speaker}: ${line.text}` : `${lineTime}, ${line.text}`}
    >
      {line.isUnreadImport && <UnreadImportMark sessionId={props.sessionId} lineId={line.id} />}
      <LineTimeButton lineTime={lineTime} onSeek={() => player.seek(line.atMediaMs)} />
      {isEdited ? (
        <TranscriptLineEditor
          sessionId={props.sessionId}
          source={source}
          line={line}
          player={player}
          nextLineId={props.nextLineId}
          nextAtMediaMs={props.nextAtMediaMs}
        />
      ) : (
        <>
          <span className={styles.speaker}>{line.speaker}</span>
          <button
            type="button"
            className={styles.text}
            {...{ [LINE_TEXT_ATTRIBUTE]: line.id }}
            disabled={props.isBeingCreated}
            onClick={(event) => editLine(line.id, findClickedCaretIndex(event))}
          >
            {line.text}
          </button>
        </>
      )}
    </li>
  );
});

/** The time in front of a line, a button: moves the playback to the line's point without starting it. */
function LineTimeButton(props: { lineTime: string; onSeek: () => void }) {
  const { t } = useLingui();
  return (
    <button
      type="button"
      className={styles.time}
      title={t({
        comment: "Tooltip of the time in front of a transcript line, a button, in the room “Transkription”",
        message: "An diese Stelle springen",
      })}
      onClick={props.onSeek}
    >
      {props.lineTime}
    </button>
  );
}

/**
 * The stripe at the left edge of an imported line that is not read yet: a button that marks the line as read. For
 * screen readers the line says “importiert, noch nicht gelesen”.
 */
function UnreadImportMark(props: { sessionId: string; lineId: string }) {
  const { t } = useLingui();
  const changeLines = useLineChangeFunction(props.sessionId);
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
        title={t({
          comment: "Tooltip of the stripe at the left edge of an imported transcript line that was not looked at yet",
          message: "Importiert, noch nicht gelesen. Klick: als gelesen markieren",
        })}
        onClick={() =>
          void changeLines((platform) => platform.markTranscriptLinesRead([props.lineId])).catch(showErrorToast)
        }
      />
    </>
  );
}
