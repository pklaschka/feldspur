import { useQueryClient } from "@tanstack/react-query";
import { useEffectEvent, useLayoutEffect, useState } from "react";
import type { SessionView, SourceNoteView } from "../../../../shared/api/index.ts";
import { getSessionViewQuery, usePlatform } from "../../../platform/index.ts";
import { createSerialQueue } from "../serialQueue.ts";
import { isSameSourceNoteDraft, type SourceNoteDraft } from "./newSourceNoteDrafts.ts";
import { sourceNoteEdits, type AfterSourceNoteSaving, type SourceNoteEdit } from "./sourceNoteEdits.ts";
import { useSourceNoteChange } from "./useSourceNoteChange.ts";

/**
 * A stored note while it stands as fields (`sourceNoteEdits`): what is typed and set stays a draft until the project
 * has it, and a stored value from elsewhere (undo) takes the draft's place. What is not stored when the fields
 * disappear with their recording is stored then.
 *
 * @returns The draft and its setter; `saveSourceNote`, which stores text and range in one step of the history (nothing
 *   if nothing changed; an emptied text counts as not changed) and then does with the fields what it was told;
 *   `deleteOpenSourceNote`, which deletes at once and then calls `onDeleted`. Each waits for the one before it. If one
 *   of them fails, a message says why and the fields stay open with the draft.
 */
export function useSourceNoteEditing(sessionId: string, sourceNote: SourceNoteView) {
  const sourceNoteId = sourceNote.id;
  const { storeDraft, removeSourceNote } = useSourceNoteStoring(sessionId, sourceNote);
  const edit = sourceNoteEdits.useValue((state) => state.editBySourceNoteId[sourceNoteId]);
  const projectDraft = getSavedSourceNoteDraft(sourceNote);
  const draft = edit ? getCurrentDraft(edit, projectDraft) : projectDraft;
  const [serialQueue] = useState(createSerialQueue);
  const runAfterLastChange = (change: () => Promise<unknown> | void) => void serialQueue.run(async () => change());
  const saveSourceNote = (afterSaving: AfterSourceNoteSaving) =>
    runAfterLastChange(() => {
      const openEdit = sourceNoteEdits.get().editBySourceNoteId[sourceNoteId];
      if (openEdit) return storeDraft(openEdit, afterSaving);
    });
  // Stores a changed draft as its fields go; an unchanged one is left alone.
  const saveWhenRemoved = useEffectEvent(() => {
    const openEdit = sourceNoteEdits.get().editBySourceNoteId[sourceNoteId];
    if (!openEdit || isSameSourceNoteDraft(openEdit.draft, openEdit.savedDraft)) return;
    // Taken now: leaving the session clears the store.
    runAfterLastChange(() => storeDraft(openEdit, "stay"));
  });
  // Syncs the project with the fields disappearing (another recording, another room). A layout effect, because its
  // cleanup still runs before the session clears its stores.
  useLayoutEffect(() => () => saveWhenRemoved(), []);
  return {
    draft,
    setDraft: (changedDraft: SourceNoteDraft) =>
      sourceNoteEdits.send({
        type: "changeSourceNote",
        sourceNoteId,
        edit: { draft: changedDraft, savedDraft: projectDraft },
      }),
    saveSourceNote,
    deleteOpenSourceNote: (onDeleted: () => void) => runAfterLastChange(() => removeSourceNote(onDeleted)),
  };
}

/** What of a stored note its fields can change. */
export function getSavedSourceNoteDraft({ text, fromMediaMs, toMediaMs }: SourceNoteView): SourceNoteDraft {
  return {
    text,
    fromMediaMs,
    toMediaMs,
  };
}

/**
 * The two changes the fields of a stored note make in the project.
 *
 * @returns `storeDraft`, which stores what differs from the project's note and then does with the fields what it was
 *   told; `removeSourceNote`, which deletes the note, closes its fields and then calls `onRemoved`.
 */
function useSourceNoteStoring(sessionId: string, sourceNote: SourceNoteView) {
  const sourceNoteId = sourceNote.id;
  const { changeSourceNotes } = useSourceNoteChange(sessionId);
  const findLatestSourceNote = useFindLatestSourceNoteFunction(sessionId, sourceNoteId);
  const storeDraft = (openEdit: SourceNoteEdit, afterSaving: AfterSourceNoteSaving) => {
    const latestSourceNote = findLatestSourceNote();
    if (!latestSourceNote) return sourceNoteEdits.send({ type: "closeSourceNote", sourceNoteId, returnsFocus: false });
    const savedDraft = getSavedSourceNoteDraft(latestSourceNote);
    const typedDraft = getCurrentDraft(openEdit, savedDraft);
    const changedDraft = { ...typedDraft, text: typedDraft.text.trim() || savedDraft.text };
    const showSaved = (storedDraft: SourceNoteDraft) =>
      sourceNoteEdits.send({
        type: "sourceNoteSaved",
        sourceNoteId,
        sentDraft: openEdit.draft,
        savedDraft: storedDraft,
        afterSaving,
      });
    if (isSameSourceNoteDraft(changedDraft, savedDraft)) return showSaved(savedDraft);
    return changeSourceNotes(
      (platform) => platform.updateSourceNote(sourceNoteId, changedDraft),
      (sessionView) => showSaved(getSavedSourceNoteDraft(findLatestSourceNote(sessionView) ?? sourceNote)),
    );
  };
  const removeSourceNote = (onRemoved: () => void) =>
    changeSourceNotes(
      (platform) => platform.deleteSourceNote(sourceNoteId),
      () => {
        sourceNoteEdits.send({ type: "closeSourceNote", sourceNoteId, returnsFocus: false });
        onRemoved();
      },
    );
  return { storeDraft, removeSourceNote };
}

/** Finds a note in the project as the page knows it now, also outside rendering. */
function useFindLatestSourceNoteFunction(sessionId: string, sourceNoteId: string) {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  return (sessionView?: SessionView) =>
    (sessionView ?? queryClient.getQueryData(getSessionViewQuery(platform, sessionId).queryKey))?.sourceNotes.find(
      (candidate) => candidate.id === sourceNoteId,
    );
}

/** The draft of an open note; the stored values once the project holds others than those it was made on (undo). */
function getCurrentDraft({ draft, savedDraft }: SourceNoteEdit, projectDraft: SourceNoteDraft) {
  return isSameSourceNoteDraft(savedDraft, projectDraft) ? draft : projectDraft;
}
