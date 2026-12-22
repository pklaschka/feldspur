import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useRef } from "react";
import type { SourceNoteView, SourceView } from "../../../../shared/api.ts";
import { useErrorToast } from "../../../errors/index.ts";
import { useSessionChangeMutation } from "../../../files/index.ts";
import { announce, Checkbox } from "../../../ui/index.ts";
import type { RecordingPlayer } from "../recording/recordingPlayer.ts";
import { transcription } from "../store.ts";
import { formatNoteSpanEnds, type NoteSpan } from "./noteSpan.ts";
import styles from "./SourceNoteRow.module.css";

/** Properties of `SourceNoteRow`. */
interface SourceNoteRowProps {
  sessionId: string;
  note: SourceNoteView;
  source: SourceView;
  player: RecordingPlayer;
  /** The text takes the focus as it appears: the fields of the note were just closed by key. */
  takesFocus: boolean;
  /** Called on a click on the text: the note is to become fields. */
  onEdit: () => void;
}

/**
 * A note to be read: the box that ticks it off, its span, its text. A click on the span takes the playback to its
 * start, a click on the text opens the fields. What is done is struck through and stays in its place. A note a jump led
 * to (“Öffnen” in the list “Offen”, a click on its band in the waveform) is tinted for a moment and has the focus on
 * its box.
 */
export function SourceNoteRow(props: SourceNoteRowProps) {
  const { t } = useLingui();
  const { note } = props;
  const rowRef = useRef<HTMLDivElement>(null);
  const showErrorToast = useErrorToast();
  const sessionChangeMutation = useSessionChangeMutation(props.sessionId);
  const isHighlighted = transcription.useValue(
    ({ highlight }) => highlight?.kind === "sourceNote" && highlight.sourceNoteId === note.id,
  );
  // Syncs the keyboard focus (and with it the scroll position) with the note the room points out.
  useEffect(() => {
    if (isHighlighted) rowRef.current?.querySelector("input")?.focus();
  }, [isHighlighted]);
  const noteText = note.text;
  const setDone = (isDone: boolean) =>
    sessionChangeMutation.mutate((platform) => platform.updateSourceNote(note.id, { done: isDone }), {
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
      data-done={note.done || undefined}
      data-highlighted={isHighlighted || undefined}
    >
      <Checkbox labelHidden checked={note.done} onChange={setDone}>
        <Trans comment="Name of the box at a work note on a recording, read out only; {noteText}: the note's text">
          Erledigt: {noteText}
        </Trans>
      </Checkbox>
      <SourceNoteContent {...props} />
    </div>
  );
}

/** Span and text of the note, each a button, reading as one paragraph. */
function SourceNoteContent({ note, source, player, takesFocus, onEdit }: SourceNoteRowProps) {
  const { t } = useLingui();
  const { fromMediaMs } = note;
  const editLabel = t({
    comment: "What a click on the text of a work note does, read out after the text",
    message: "Notiz ändern",
  });
  return (
    <div className={styles.content}>
      {fromMediaMs !== null && (
        <button type="button" className={styles.span} onClick={() => player.seek(fromMediaMs)}>
          <NoteSpanText source={source} noteSpan={note} />
        </button>
      )}
      <button
        type="button"
        className={styles.text}
        // eslint-disable-next-line jsx-a11y/no-autofocus -- only as it comes back in place of the fields that had the focus
        autoFocus={takesFocus}
        {...{ "aria-description": editLabel }}
        onClick={onEdit}
      >
        {fromMediaMs !== null && (
          <span aria-hidden="true" className={styles.spanSpace}>
            <NoteSpanText source={source} noteSpan={note} />
          </span>
        )}
        {note.text}
      </button>
    </div>
  );
}

/** The span of a note as its row writes it: “10:47 – 10:52”, or “10:47” for a single point. */
function NoteSpanText(props: { source: SourceView; noteSpan: NoteSpan }) {
  const { from: fromText, to: toText } = formatNoteSpanEnds(props.source, props.noteSpan);
  if (toText === null) return fromText;
  return (
    <Trans comment="Span of time of a work note in a recording, such as 10:47 – 10:52">
      {fromText} – {toText}
    </Trans>
  );
}
