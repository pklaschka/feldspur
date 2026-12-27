import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useRef } from "react";
import type { SourceNoteView, SourceView } from "../../../../shared/api.ts";
import { useErrorToast } from "../../../errors/index.ts";
import { useSessionChangeMutation } from "../../../files/index.ts";
import { announce, Checkbox } from "../../../ui/index.ts";
import type { RecordingPlayer } from "../recording/recordingPlayer.ts";
import { RecordingPointTime } from "../RecordingPointTime.tsx";
import { SearchedText, useSearchedText } from "../SearchedText.tsx";
import { transcription } from "../store.ts";
import { formatSourceNoteRange, type SourceNoteRange } from "./sourceNoteRange.ts";
import styles from "./SourceNoteRow.module.css";

/** Properties of `SourceNoteRow`. */
interface SourceNoteRowProps {
  sessionId: string;
  sourceNote: SourceNoteView;
  source: SourceView;
  player: RecordingPlayer;
  /** The text takes the focus as it appears: the fields of the note were just closed by key. */
  takesFocus: boolean;
  /** Called on a click on the text: the note is to become fields. */
  onEdit: () => void;
}

/**
 * A note to be read: the box that ticks it off, its range, its text. A click on the range takes the playback to its
 * start, a click on the text opens the fields. What is done is struck through and stays in its place. A note a jump led
 * to (“Öffnen” in the list “Offen”, a click on its band in the waveform) is tinted for a moment and has the focus on
 * its box.
 */
export function SourceNoteRow(props: SourceNoteRowProps) {
  const { t } = useLingui();
  const { sourceNote } = props;
  const rowRef = useRef<HTMLDivElement>(null);
  const showErrorToast = useErrorToast();
  const sessionChangeMutation = useSessionChangeMutation(props.sessionId);
  const isHighlighted = transcription.useValue(
    ({ highlight }) => highlight?.kind === "sourceNote" && highlight.sourceNoteId === sourceNote.id,
  );
  // Syncs the keyboard focus (and with it the scroll position) with the note the room points out.
  useEffect(() => {
    if (isHighlighted) rowRef.current?.querySelector("input")?.focus();
  }, [isHighlighted]);
  const sourceNoteText = sourceNote.text;
  const setDone = (isDone: boolean) =>
    sessionChangeMutation.mutate((platform) => platform.updateSourceNote(sourceNote.id, { done: isDone }), {
      onSuccess: () =>
        announce(
          isDone
            ? t({ comment: "Read out after a work note was ticked off", message: "erledigt" })
            : t({ comment: "Read out after the tick was taken off a work note", message: "wieder offen" }),
        ),
      onError: showErrorToast,
    });
  return (
    <div
      ref={rowRef}
      className={styles.sourceNoteRow}
      data-done={sourceNote.done || undefined}
      data-highlighted={isHighlighted || undefined}
    >
      <Checkbox labelHidden checked={sourceNote.done} onChange={setDone}>
        <Trans comment="Name of the box at a work note on a recording, read out only; {sourceNoteText}: the note's text">
          Erledigt: {sourceNoteText}
        </Trans>
      </Checkbox>
      <SourceNoteContent {...props} />
    </div>
  );
}

/** Range and text of the note, each a button, reading as one paragraph. */
function SourceNoteContent({ sourceNote, source, player, takesFocus, onEdit }: SourceNoteRowProps) {
  const { t } = useLingui();
  const { fromMediaMs } = sourceNote;
  const searchedText = useSearchedText({ kind: "sourceNote", sourceNoteId: sourceNote.id });
  const editLabel = t({
    comment: "What a click on the text of a work note does, read out after the text",
    message: "Notiz ändern",
  });
  return (
    <div className={styles.content}>
      {fromMediaMs !== null && (
        <button type="button" className={styles.sourceNoteRange} onClick={() => player.seek(fromMediaMs)}>
          <SourceNoteRangeText source={source} sourceNoteRange={sourceNote} />
        </button>
      )}
      <button
        type="button"
        className={styles.text}
        // eslint-disable-next-line jsx-a11y/no-autofocus -- only as it comes back in place of the fields that had the focus
        autoFocus={takesFocus}
        // eslint-disable-next-line jsx-a11y/role-supports-aria-props -- a global attribute (ARIA 1.3), see `Switch.tsx`
        aria-description={editLabel}
        onClick={onEdit}
      >
        {fromMediaMs !== null && (
          <span aria-hidden="true" className={styles.sourceNoteRangeSpace}>
            <SourceNoteRangeText source={source} sourceNoteRange={sourceNote} />
          </span>
        )}
        <SearchedText text={sourceNote.text} searchedText={searchedText} />
      </button>
    </div>
  );
}

/** The range of a note as its row writes it: “10:47 – 10:52”, or “10:47” for a single point. */
function SourceNoteRangeText(props: { source: SourceView; sourceNoteRange: SourceNoteRange }) {
  const { source } = props;
  const { from: fromText, to: toText } = formatSourceNoteRange(source, props.sourceNoteRange);
  if (fromText === null) return null;
  if (toText === null) return <RecordingPointTime source={source}>{fromText}</RecordingPointTime>;
  return (
    <Trans comment="Time range of a work note in a recording, such as 10:47 – 10:52">
      <RecordingPointTime source={source}>{fromText}</RecordingPointTime> –{" "}
      <RecordingPointTime source={source}>{toText}</RecordingPointTime>
    </Trans>
  );
}
