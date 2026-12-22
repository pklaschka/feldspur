import { Trans } from "@lingui/react/macro";
import { useId, useState, type ReactNode } from "react";
import type { SessionView, SourceView } from "../../../../shared/api.ts";
import { Caption } from "../../../ui/index.ts";
import { focusByAttribute } from "../focusTargets.ts";
import type { RecordingPlayer } from "../recording/recordingPlayer.ts";
import { getNotesOfSource } from "./noteSpan.ts";
import { NEW_NOTE_LINK_ATTRIBUTE, NewSourceNote } from "./NewSourceNote.tsx";
import { SOURCE_NOTES_ATTRIBUTE, SourceNoteEditor } from "./SourceNoteEditor.tsx";
import { SourceNoteRow } from "./SourceNoteRow.tsx";
import styles from "./SourceNotes.module.css";

/** Properties of `SourceNotes`: fixed for Stufe 6, the room hands exactly these. */
export interface SourceNotesProps {
  sessionView: SessionView;
  /** The recording whose notes are shown. */
  source: SourceView;
  /** Its player, for “Von: hier” and jumping to a note's span. */
  player: RecordingPlayer;
}

/**
 * “Notizen zur Datei” in the playback column: the notes of the recording with their checkboxes, and the link that adds
 * one, with a span of time if wished. Opens the new note the store asks for (`newNoteRequestSourceId`) and points out
 * the note the store highlights.
 */
export function SourceNotes(props: SourceNotesProps): ReactNode {
  const { sessionView, source, player } = props;
  const headingId = useId();
  return (
    <section className={styles.sourceNotes} aria-labelledby={headingId} {...{ [SOURCE_NOTES_ATTRIBUTE]: "" }}>
      <Caption as="h3" id={headingId} className={styles.heading}>
        <Trans comment="Heading in the playback column of the room “Transkription”, above the researcher's work notes on the open recording">
          Notizen zur Datei
        </Trans>
      </Caption>
      <SourceNoteList {...props} />
      <NewSourceNote key={source.id} sessionId={sessionView.session.id} source={source} player={player} />
      <p className={styles.hint}>
        <Trans comment="Below the work notes on a recording">
          Notizen sind dein Arbeitsstand. Sie kommen nicht ins Einsatztranskript.
        </Trans>
      </p>
    </section>
  );
}

/** The notes of the recording, each to be read or, one at a time, as fields. */
function SourceNoteList({ sessionView, source, player }: SourceNotesProps) {
  // Which note stands as fields; at most one at a time.
  const [editedNoteId, setEditedNoteId] = useState<string | null>(null);
  // The note whose fields were just closed by key: its text takes the focus back.
  const [refocusedNoteId, setRefocusedNoteId] = useState<string | null>(null);
  const sessionId = sessionView.session.id;
  const notes = getNotesOfSource(sessionView.notes, source.id);
  const editNote = (noteId: string) => {
    setRefocusedNoteId(null);
    setEditedNoteId(noteId);
  };
  const closeEditor = (noteId: string, returnsFocus: boolean) => {
    // Storing one note may end after the next was opened; that one stays.
    setEditedNoteId((currentNoteId) => (currentNoteId === noteId ? null : currentNoteId));
    if (returnsFocus) setRefocusedNoteId(noteId);
  };
  /** The deleted note took the focus with it: on to the next box, or without one to the link for a new note. */
  const focusAfterDeletion = (noteId: string) => {
    const noteIndex = notes.findIndex((note) => note.id === noteId);
    const nextNote = notes[noteIndex + 1] ?? notes[noteIndex - 1];
    if (nextNote) document.getElementById(getNoteElementId(nextNote.id))?.querySelector("input")?.focus();
    else focusByAttribute(NEW_NOTE_LINK_ATTRIBUTE);
  };
  if (notes.length === 0) return null;
  return (
    <ul className={styles.list}>
      {notes.map((note) => (
        <li key={note.id} id={getNoteElementId(note.id)} className={styles.item}>
          {note.id === editedNoteId ? (
            <SourceNoteEditor
              sessionId={sessionId}
              note={note}
              source={source}
              player={player}
              onClose={(returnsFocus) => closeEditor(note.id, returnsFocus)}
              onDeleted={() => focusAfterDeletion(note.id)}
            />
          ) : (
            <SourceNoteRow
              sessionId={sessionId}
              note={note}
              source={source}
              player={player}
              takesFocus={note.id === refocusedNoteId}
              onEdit={() => editNote(note.id)}
            />
          )}
        </li>
      ))}
    </ul>
  );
}

/** The id of a note's element in the list. */
const getNoteElementId = (noteId: string) => `source-note-${noteId}`;
