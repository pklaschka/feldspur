import { useState } from "react";
import type { SourceNoteView } from "../../../../shared/api.ts";
import { useErrorToast } from "../../../errors/index.ts";
import { useSessionChangeMutation } from "../../../files/index.ts";
import type { SourceNoteDraft } from "./newNoteDrafts.ts";

const isSameDraft = (one: SourceNoteDraft, other: SourceNoteDraft) =>
  one.text === other.text && one.fromMediaMs === other.fromMediaMs && one.toMediaMs === other.toMediaMs;

/**
 * A stored note while it stands as fields: what is typed and set stays a draft until it is saved, and a new stored value
 * (after saving, undo) takes the draft's place, as in `useDraft`.
 *
 * @returns The draft and its setter; `saveNote`, which stores text and span in one step of the history and then calls
 *   `onSaved` (at once if nothing changed; an emptied text counts as not changed); `deleteNote`, which deletes at once.
 *   If one of them fails, a message says why and the draft stays.
 */
export function useSourceNoteEditing(sessionId: string, note: SourceNoteView) {
  const showErrorToast = useErrorToast();
  const sessionChangeMutation = useSessionChangeMutation(sessionId);
  const savedDraft: SourceNoteDraft = { text: note.text, fromMediaMs: note.fromMediaMs, toMediaMs: note.toMediaMs };
  const [draft, setDraft] = useState(savedDraft);
  const [lastSavedDraft, setLastSavedDraft] = useState(savedDraft);
  if (!isSameDraft(lastSavedDraft, savedDraft)) {
    setLastSavedDraft(savedDraft);
    setDraft(savedDraft);
  }
  const saveNote = (onSaved: () => void) => {
    if (sessionChangeMutation.isPending) return;
    const changedDraft = { ...draft, text: draft.text.trim() || note.text };
    if (isSameDraft(changedDraft, savedDraft)) return onSaved();
    // A promise instead of callbacks: these would stay silent once another note was opened and these fields are gone.
    sessionChangeMutation
      .mutateAsync((platform) => platform.updateSourceNote(note.id, changedDraft))
      .then(onSaved, showErrorToast);
  };
  const deleteNote = (onDeleted: () => void) => {
    if (sessionChangeMutation.isPending) return;
    // Callbacks of `mutate` would not come: the note is gone from the list by then, and these fields with it.
    sessionChangeMutation.mutateAsync((platform) => platform.deleteSourceNote(note.id)).then(onDeleted, showErrorToast);
  };
  return { draft, setDraft, saveNote, deleteNote };
}
