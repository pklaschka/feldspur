import { useQueryClient } from "@tanstack/react-query";
import { useEffectEvent, useLayoutEffect, useState } from "react";
import type { SessionView, SourceNoteView } from "../../../../shared/api.ts";
import { getSessionViewQuery, usePlatform } from "../../../platform/index.ts";
import { createSerialQueue } from "../serialQueue.ts";
import { isSameNoteDraft, type SourceNoteDraft } from "./newNoteDrafts.ts";
import { noteEdits, type AfterNoteSaving, type NoteEdit } from "./noteEdits.ts";
import { useNoteChangeMutation } from "./useNoteChangeMutation.ts";

/** What of a stored note its fields can change. */
export const getSavedNoteDraft = ({ text, fromMediaMs, toMediaMs }: SourceNoteView): SourceNoteDraft => ({
  text,
  fromMediaMs,
  toMediaMs,
});

/** The draft of an open note; the stored values once the project holds others than those it was made on (undo). */
const getCurrentDraft = ({ draft, savedDraft }: NoteEdit, projectDraft: SourceNoteDraft) =>
  isSameNoteDraft(savedDraft, projectDraft) ? draft : projectDraft;

/** Finds a note in the project as the page knows it now, also outside rendering. */
function useFindLatestNoteFunction(sessionId: string, noteId: string) {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  return (sessionView?: SessionView) =>
    (sessionView ?? queryClient.getQueryData(getSessionViewQuery(platform, sessionId).queryKey))?.notes.find(
      (candidate) => candidate.id === noteId,
    );
}

/**
 * A stored note while it stands as fields (`noteEdits`): what is typed and set stays a draft until the project has it,
 * and a stored value from elsewhere (undo) takes the draft's place. What is not stored when the fields disappear with
 * their recording is stored then.
 *
 * @returns The draft and its setter; `saveNote`, which stores text and span in one step of the history (nothing if
 *   nothing changed; an emptied text counts as not changed) and then does with the fields what it was told;
 *   `deleteNote`, which deletes at once and then calls `onDeleted`. Each waits for the one before it. If one of them
 *   fails, a message says why and the fields stay open with the draft.
 */
export function useSourceNoteEditing(sessionId: string, note: SourceNoteView) {
  const noteId = note.id;
  const { changeNotes } = useNoteChangeMutation(sessionId);
  const findLatestNote = useFindLatestNoteFunction(sessionId, noteId);
  const edit = noteEdits.useValue((state) => state.editByNoteId[noteId]);
  const projectDraft = getSavedNoteDraft(note);
  const draft = edit ? getCurrentDraft(edit, projectDraft) : projectDraft;
  const [serialQueue] = useState(createSerialQueue);
  const runAfterLastChange = (change: () => Promise<unknown> | void) => void serialQueue.run(async () => change());
  const storeDraft = (openEdit: NoteEdit, afterSaving: AfterNoteSaving) => {
    const latestNote = findLatestNote();
    if (!latestNote) return noteEdits.send({ type: "closeNote", noteId, returnsFocus: false });
    const savedDraft = getSavedNoteDraft(latestNote);
    const typedDraft = getCurrentDraft(openEdit, savedDraft);
    const changedDraft = { ...typedDraft, text: typedDraft.text.trim() || savedDraft.text };
    const showSaved = (storedDraft: SourceNoteDraft) =>
      noteEdits.send({ type: "noteSaved", noteId, sentDraft: openEdit.draft, savedDraft: storedDraft, afterSaving });
    if (isSameNoteDraft(changedDraft, savedDraft)) return showSaved(savedDraft);
    return changeNotes(
      (platform) => platform.updateSourceNote(noteId, changedDraft),
      (sessionView) => showSaved(getSavedNoteDraft(findLatestNote(sessionView) ?? note)),
    );
  };
  const saveNote = (afterSaving: AfterNoteSaving) =>
    runAfterLastChange(() => {
      const openEdit = noteEdits.get().editByNoteId[noteId];
      if (openEdit) return storeDraft(openEdit, afterSaving);
    });
  const saveWhenRemoved = useEffectEvent(() => {
    const openEdit = noteEdits.get().editByNoteId[noteId];
    if (!openEdit || isSameNoteDraft(openEdit.draft, openEdit.savedDraft)) return;
    // Taken now: leaving the session clears the store.
    runAfterLastChange(() => storeDraft(openEdit, "stay"));
  });
  // Syncs the project with the fields disappearing (another recording, another room). A layout effect, because its
  // cleanup still runs before the session clears its stores.
  useLayoutEffect(() => () => saveWhenRemoved(), []);
  return {
    draft,
    setDraft: (changedDraft: SourceNoteDraft) =>
      noteEdits.send({ type: "changeNote", noteId, edit: { draft: changedDraft, savedDraft: projectDraft } }),
    saveNote,
    deleteNote: (onDeleted: () => void) =>
      runAfterLastChange(() =>
        changeNotes(
          (platform) => platform.deleteSourceNote(noteId),
          () => {
            noteEdits.send({ type: "closeNote", noteId, returnsFocus: false });
            onDeleted();
          },
        ),
      ),
  };
}
