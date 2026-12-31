import { Trans } from "@lingui/react/macro";
import { useEffect, useId, type ReactNode } from "react";
import type { SessionView, SourceView } from "../../../../shared/api.ts";
import { Caption } from "../../../ui/index.ts";
import { focusByAttribute } from "../textFields/focusTargets.ts";
import type { RecordingPlayer } from "../recording/recordingPlayer.ts";
import { sourceNoteEdits } from "./sourceNoteEdits.ts";
import { getSourceNotesOfRecording } from "./sourceNoteRange.ts";
import { NEW_SOURCE_NOTE_LINK_ATTRIBUTE, NewSourceNote } from "./NewSourceNote.tsx";
import { SOURCE_NOTES_ATTRIBUTE, SourceNoteEditor } from "./SourceNoteEditor.tsx";
import { SourceNoteRow } from "./SourceNoteRow.tsx";
import { getSavedSourceNoteDraft } from "./useSourceNoteEditing.ts";
import styles from "./SourceNotes.module.css";

/** Properties of `SourceNotes`. */
export interface SourceNotesProps {
  sessionView: SessionView;
  /** The recording whose notes are shown. */
  source: SourceView;
  /** Its player, for “Von: hier” and jumping to a note's range. */
  player: RecordingPlayer;
}

/**
 * “Notizen zur Datei” in the playback column: the notes of the recording with their checkboxes, and the link that adds
 * one, with a time range if wished. Opens the new note the store asks for (`newNoteRequestSourceId`) and points out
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

/** The notes of the recording, each to be read or as fields. */
function SourceNoteList({ sessionView, source, player }: SourceNotesProps) {
  const { editBySourceNoteId, openedSourceNoteId, refocusedSourceNoteId } = sourceNoteEdits.useValue((state) => state);
  const sessionId = sessionView.session.id;
  const sourceId = source.id;
  const sourceNotes = getSourceNotesOfRecording(sessionView.sourceNotes, sourceId);
  // Syncs the store of the open fields with the recording being left.
  useEffect(() => () => sourceNoteEdits.send({ type: "leaveRecording" }), [sourceId]);
  /** The deleted note took the focus with it: on to the next box, or without one to the link for a new note. */
  const focusAfterDeletion = (sourceNoteId: string) => {
    const sourceNoteIndex = sourceNotes.findIndex((sourceNote) => sourceNote.id === sourceNoteId);
    const nextSourceNote = sourceNotes[sourceNoteIndex + 1] ?? sourceNotes[sourceNoteIndex - 1];
    if (nextSourceNote)
      document.getElementById(getSourceNoteElementId(nextSourceNote.id))?.querySelector("input")?.focus();
    else focusByAttribute(NEW_SOURCE_NOTE_LINK_ATTRIBUTE);
  };
  if (sourceNotes.length === 0) return null;
  return (
    <ul className={styles.list}>
      {sourceNotes.map((sourceNote) => (
        <li key={sourceNote.id} id={getSourceNoteElementId(sourceNote.id)} className={styles.sourceNoteItem}>
          {editBySourceNoteId[sourceNote.id] ? (
            <SourceNoteEditor
              sessionId={sessionId}
              sourceNote={sourceNote}
              source={source}
              player={player}
              takesFocus={sourceNote.id === openedSourceNoteId}
              onDeleted={() => focusAfterDeletion(sourceNote.id)}
            />
          ) : (
            <SourceNoteRow
              sessionId={sessionId}
              sourceNote={sourceNote}
              source={source}
              player={player}
              takesFocus={sourceNote.id === refocusedSourceNoteId}
              onEdit={() =>
                sourceNoteEdits.send({
                  type: "openSourceNote",
                  sourceNoteId: sourceNote.id,
                  savedDraft: getSavedSourceNoteDraft(sourceNote),
                })
              }
            />
          )}
        </li>
      ))}
    </ul>
  );
}

/** The id of a note's element in the list. */
function getSourceNoteElementId(sourceNoteId: string) {
  return `source-note-${sourceNoteId}`;
}
