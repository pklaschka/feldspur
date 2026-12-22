import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useEffectEvent, useRef, type Ref, type RefObject } from "react";
import type { SourceView } from "../../../../shared/api.ts";
import { useCommand } from "../../../commands/index.ts";
import { announce, Button, Icon, LinkButton } from "../../../ui/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../commands.ts";
import type { RecordingPlayer } from "../recording/recordingPlayer.ts";
import { transcription } from "../store.ts";
import { newNoteDrafts, type SourceNoteDraft } from "./newNoteDrafts.ts";
import { SourceNoteFields } from "./SourceNoteFields.tsx";
import { useNoteChangeMutation } from "./useNoteChangeMutation.ts";
import styles from "./NewSourceNote.module.css";

/** Marks the link that opens a new note, so the focus can go there when the last note is deleted. */
export const NEW_NOTE_LINK_ATTRIBUTE = "data-new-note-link";

/**
 * “+ Notiz, auf Wunsch mit Zeitspanne” below the notes of a recording. The link gives way to the fields of the new
 * note: the text field with the focus, the span, “Anlegen” (Enter) and “Abbrechen” (Esc); afterwards the link is back
 * and has the focus. The command `addNote` does the same, and so does a new note asked for from outside
 * (`newNoteRequestSourceId` in the room's store), which starts at the point the playback stands at. If storing fails,
 * the text stays.
 */
export function NewSourceNote(props: { sessionId: string; source: SourceView; player: RecordingPlayer }) {
  const { source, player } = props;
  const draft = newNoteDrafts.useValue((state) => state.draftBySourceId[source.id]);
  const isRequested = transcription.useValue((state) => state.newNoteRequestSourceId === source.id);
  const takesFocus = newNoteDrafts.useValue((state) => state.takesFocus);
  const textFieldRef = useRef<HTMLTextAreaElement>(null);
  const openNewNote = (fromMediaMs: number | null) => {
    newNoteDrafts.send({ type: "openNewNote", sourceId: source.id, fromMediaMs });
    textFieldRef.current?.focus();
  };
  useCommand(TRANSCRIPTION_COMMANDS.addNote, () => openNewNote(null));
  const openRequestedNote = useEffectEvent(() => {
    transcription.send({ type: "takeNewNoteRequest" });
    openNewNote(Math.round(player.getSnapshot().positionMediaMs));
  });
  // Syncs the new note with a request from outside (the room's store), once per request.
  useEffect(() => {
    if (isRequested) openRequestedNote();
  }, [isRequested]);
  // Syncs the store with leaving the recording: a draft met again on coming back does not take the focus.
  useEffect(() => () => newNoteDrafts.send({ type: "releaseFocus" }), []);
  return (
    <div className={styles.newSourceNote}>
      {draft ? (
        <NewSourceNoteForm
          sessionId={props.sessionId}
          source={source}
          player={player}
          draft={draft}
          takesFocus={takesFocus}
          textFieldRef={textFieldRef}
          onClose={() => newNoteDrafts.send({ type: "closeNewNote", sourceId: source.id })}
        />
      ) : (
        <LinkButton
          // eslint-disable-next-line jsx-a11y/no-autofocus -- only as it comes back in place of the fields that had the focus
          autoFocus={takesFocus}
          className={styles.link}
          {...{ [NEW_NOTE_LINK_ATTRIBUTE]: "" }}
          onClick={() => openNewNote(null)}
        >
          <Icon name="plus" />
          <Trans comment="Link below the work notes on a recording: opens the fields for a new note, which can carry a span of time">
            Notiz, auf Wunsch mit Zeitspanne
          </Trans>
        </LinkButton>
      )}
    </div>
  );
}

/**
 * Stores a new note; its fields close once the project has it.
 *
 * @param formRef The fields: only while they are on the page does the link that comes back take the focus.
 * @returns Whether there is a text to store and none under way; `createNote`, which does nothing otherwise.
 */
function useNoteCreation(
  sessionId: string,
  sourceId: string,
  draft: SourceNoteDraft,
  formRef: RefObject<HTMLFormElement | null>,
) {
  const { t } = useLingui();
  const { isPending, changeNotes } = useNoteChangeMutation(sessionId);
  const text = draft.text.trim();
  const canCreate = text !== "" && !isPending;
  const createNote = () => {
    if (!canCreate) return;
    void changeNotes(
      (platform) => platform.addSourceNote(sourceId, { ...draft, text }),
      () => {
        announce(t({ comment: "Read out after a new work note was stored", message: "Notiz angelegt" }));
        newNoteDrafts.send({
          type: "newNoteStored",
          sourceId,
          storedDraft: draft,
          isShown: formRef.current !== null,
        });
      },
    );
  };
  return { canCreate, createNote };
}

/** The fields of a new note with “Anlegen” and “Abbrechen”. */
function NewSourceNoteForm(props: {
  sessionId: string;
  source: SourceView;
  player: RecordingPlayer;
  draft: SourceNoteDraft;
  takesFocus: boolean;
  textFieldRef: Ref<HTMLTextAreaElement>;
  onClose: () => void;
}) {
  const { t } = useLingui();
  const { source, draft, onClose } = props;
  const formRef = useRef<HTMLFormElement>(null);
  const { canCreate, createNote } = useNoteCreation(props.sessionId, source.id, draft, formRef);
  return (
    <form
      ref={formRef}
      aria-label={t({
        comment: "Name of the fields for a new work note on a recording, read out only",
        message: "Neue Notiz",
      })}
      onSubmit={(event) => {
        event.preventDefault();
        createNote();
      }}
    >
      <SourceNoteFields
        source={source}
        player={props.player}
        draft={draft}
        onDraftChange={(changedDraft) =>
          newNoteDrafts.send({ type: "changeNewNote", sourceId: source.id, draft: changedDraft })
        }
        onSubmit={createNote}
        onCancel={onClose}
        takesFocus={props.takesFocus}
        textFieldRef={props.textFieldRef}
      >
        <Button type="submit" size="sm" disabled={!canCreate}>
          <Trans comment="Button below the fields of a new work note: stores it">Anlegen</Trans>
        </Button>
        <Button variant="ghost" size="sm" onClick={onClose}>
          <Trans comment="Button below the fields of a new work note: closes them without storing anything">
            Abbrechen
          </Trans>
        </Button>
      </SourceNoteFields>
    </form>
  );
}
