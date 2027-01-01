import { Trans, useLingui } from "@lingui/react/macro";
import { type Ref, type RefObject, useEffect, useEffectEvent, useRef } from "react";
import type { SourceView } from "../../../../shared/api/index.ts";
import { useCommand } from "../../../commands/index.ts";
import { announce, Button, Icon, LinkButton } from "../../../ui/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../commands.ts";
import type { RecordingPlayer } from "../recordingPlayer/index.ts";
import { transcription } from "../store.ts";
import { newSourceNoteDrafts } from "./newSourceNoteDrafts.ts";
import type { SourceNoteDraft } from "../model/index.ts";
import { SourceNoteFields } from "./SourceNoteFields.tsx";
import { useSourceNoteChange } from "./useSourceNoteChange.ts";
import styles from "./NewSourceNote.module.css";

/** Marks the link that opens a new note, so the focus can go there when the last note is deleted. */
export const NEW_SOURCE_NOTE_LINK_ATTRIBUTE = "data-new-note-link";

/**
 * “+ Notiz, auf Wunsch mit Zeitspanne” below the notes of a recording. The link is replaced by the fields of the new
 * note: the text field with the focus, the range, “Anlegen” (Enter) and “Abbrechen” (Esc); afterwards the link is back
 * and has the focus. The command `addNote` does the same, and so does a new note asked for from outside
 * (`newNoteRequestSourceId` in the room's store), which starts at the current point of the playback. If storing fails,
 * the text stays.
 */
export function NewSourceNote(props: { sessionId: string; source: SourceView; player: RecordingPlayer }) {
  const { source, player } = props;
  const draft = newSourceNoteDrafts.useValue((state) => state.draftBySourceId[source.id]);
  const isRequested = transcription.useValue((state) => state.newNoteRequestSourceId === source.id);
  const takesFocus = newSourceNoteDrafts.useValue((state) => state.takesFocus);
  const textFieldRef = useRef<HTMLTextAreaElement>(null);
  const openNewSourceNote = (fromMediaMs: number | null) => {
    newSourceNoteDrafts.send({ type: "openNewSourceNote", sourceId: source.id, fromMediaMs });
    textFieldRef.current?.focus();
  };
  useCommand(TRANSCRIPTION_COMMANDS.addNote, () => openNewSourceNote(null));
  // Opens a new note at the point heard right now and takes the request, so it is not answered twice.
  const openRequestedSourceNote = useEffectEvent(() => {
    transcription.send({ type: "takeNewNoteRequest" });
    openNewSourceNote(Math.round(player.getSnapshot().positionMediaMs));
  });
  // Syncs the new note with a request from outside (the room's store), once per request.
  useEffect(() => {
    if (isRequested) openRequestedSourceNote();
  }, [isRequested]);
  // Syncs the store with leaving the recording: a draft met again on coming back does not take the focus.
  useEffect(() => () => newSourceNoteDrafts.send({ type: "releaseFocus" }), []);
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
          onClose={() => newSourceNoteDrafts.send({ type: "closeNewSourceNote", sourceId: source.id })}
        />
      ) : (
        <LinkButton
          // eslint-disable-next-line jsx-a11y/no-autofocus -- only as it comes back in place of the fields that had the focus
          autoFocus={takesFocus}
          className={styles.link}
          {...{ [NEW_SOURCE_NOTE_LINK_ATTRIBUTE]: "" }}
          onClick={() => openNewSourceNote(null)}
        >
          <Icon name="plus" />
          <Trans comment="Link below the work notes on a recording: opens the fields for a new note, which can carry a time range">
            Notiz, auf Wunsch mit Zeitspanne
          </Trans>
        </LinkButton>
      )}
    </div>
  );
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
  const { canCreate, createSourceNote } = useSourceNoteCreation(props.sessionId, source.id, draft, formRef);
  return (
    <form
      ref={formRef}
      aria-label={t({
        comment: "Name of the fields for a new work note on a recording, read out only",
        message: "Neue Notiz",
      })}
      onSubmit={(event) => {
        event.preventDefault();
        createSourceNote();
      }}
    >
      <SourceNoteFields
        source={source}
        player={props.player}
        draft={draft}
        onDraftChange={(changedDraft) =>
          newSourceNoteDrafts.send({ type: "changeNewSourceNote", sourceId: source.id, draft: changedDraft })
        }
        onSubmit={createSourceNote}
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

/**
 * Stores a new note; its fields close once the project has it.
 *
 * @param formRef The fields: only while they are on the page does the link that comes back take the focus.
 * @returns Whether there is a text to store and none under way; `createSourceNote`, which does nothing otherwise.
 */
function useSourceNoteCreation(
  sessionId: string,
  sourceId: string,
  draft: SourceNoteDraft,
  formRef: RefObject<HTMLFormElement | null>,
) {
  const { t } = useLingui();
  const { isPending, changeSourceNotes } = useSourceNoteChange(sessionId);
  const text = draft.text.trim();
  const canCreate = text !== "" && !isPending;
  const createSourceNote = () => {
    if (!canCreate) return;
    void changeSourceNotes(
      (platform) => platform.addSourceNote(sourceId, { ...draft, text }),
      () => {
        announce(t({ comment: "Read out after a new work note was stored", message: "Notiz angelegt" }));
        newSourceNoteDrafts.send({
          type: "newSourceNoteStored",
          sourceId,
          storedDraft: draft,
          isShown: formRef.current !== null,
        });
      },
    );
  };
  return { canCreate, createSourceNote };
}
