import { useLingui } from "@lingui/react/macro";
import type { FocusEvent } from "react";
import type { SourceNoteView, SourceView } from "../../../../shared/api.ts";
import { IconButton } from "../../../ui/index.ts";
import type { RecordingPlayer } from "../recording/recordingPlayer.ts";
import { SourceNoteFields } from "./SourceNoteFields.tsx";
import { useSourceNoteEditing } from "./useSourceNoteEditing.ts";
import styles from "./SourceNoteEditor.module.css";

/** Marks the section “Notizen zur Datei”, a direct part of the playback column. */
export const SOURCE_NOTES_ATTRIBUTE = "data-source-notes";

/** Properties of `SourceNoteEditor`. */
interface SourceNoteEditorProps {
  sessionId: string;
  note: SourceNoteView;
  source: SourceView;
  player: RecordingPlayer;
  /** Called when the note is to be read again; `returnsFocus`: it was closed by key, so the note takes the focus. */
  onClose: (returnsFocus: boolean) => void;
  /** Called once the note is gone from the project. */
  onDeleted: () => void;
}

/**
 * A note as fields, opened by a click on its text. Enter stores text and span in one step and closes, Esc closes
 * without storing. Leaving the fields stores too; they stay open when the focus goes elsewhere in the playback column,
 * so one can play on and set “Bis: hier”. A text emptied altogether counts as not changed: a note is taken away with
 * “Notiz löschen”, which acts at once and can be undone from its message.
 */
export function SourceNoteEditor(props: SourceNoteEditorProps) {
  const { t } = useLingui();
  const { note, onClose } = props;
  const { draft, setDraft, saveNote, deleteNote } = useSourceNoteEditing(props.sessionId, note);
  const saveOnLeaving = (event: FocusEvent<HTMLFormElement>) => {
    const nextFocus = event.relatedTarget;
    if (event.currentTarget.contains(nextFocus)) return;
    // Another window came to the front: the field keeps the focus of this one.
    if (nextFocus === null && !document.hasFocus()) return;
    const staysInColumn =
      event.currentTarget.closest(`[${SOURCE_NOTES_ATTRIBUTE}]`)?.parentElement?.contains(nextFocus) ?? false;
    saveNote(() => {
      if (!staysInColumn) onClose(false);
    });
  };
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- hears the focus leaving its fields, it is no control itself
    <form
      className={styles.sourceNoteEditor}
      aria-label={t({
        comment: "Name of the fields in which a work note on a recording is changed, read out only",
        message: "Notiz ändern",
      })}
      onSubmit={(event) => event.preventDefault()}
      onBlur={saveOnLeaving}
    >
      <SourceNoteFields
        source={props.source}
        player={props.player}
        draft={draft}
        onDraftChange={setDraft}
        onSubmit={() => saveNote(() => onClose(true))}
        onCancel={() => onClose(true)}
        takesFocus
      >
        <IconButton
          className={styles.deleteButton}
          icon="trash"
          size="sm"
          label={t({
            comment:
              "Name of the button with a bin at a work note being changed: deletes the note at once; it can be undone",
            message: "Notiz löschen",
          })}
          onClick={() => deleteNote(props.onDeleted)}
        />
      </SourceNoteFields>
    </form>
  );
}
