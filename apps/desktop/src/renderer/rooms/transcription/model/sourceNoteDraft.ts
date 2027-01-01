/** A work note while it is typed: its draft, compared with what the project holds. */
import type { SourceNoteRange } from "./sourceNoteRange.ts";
import type { SourceNoteView } from "../../../../shared/api/index.ts";

/** What is typed and set for a note but not stored yet. */
export interface SourceNoteDraft extends SourceNoteRange {
  text: string;
}

/** A note being changed. */
export interface SourceNoteEdit {
  draft: SourceNoteDraft;
  /** The stored note the draft was made on; once the project holds another (undo), the draft is out of date. */
  savedDraft: SourceNoteDraft;
}

/** Whether two drafts have the same text and the same range. */
export function isSameSourceNoteDraft(one: SourceNoteDraft, other: SourceNoteDraft): boolean {
  return one.text === other.text && one.fromMediaMs === other.fromMediaMs && one.toMediaMs === other.toMediaMs;
}

/** What of a stored note its fields can change. */
export function getSavedSourceNoteDraft({ text, fromMediaMs, toMediaMs }: SourceNoteView): SourceNoteDraft {
  return {
    text,
    fromMediaMs,
    toMediaMs,
  };
}

/** The draft of an open note; the stored values once the project holds others than those it was made on (undo). */
export function getCurrentDraft({ draft, savedDraft }: SourceNoteEdit, projectDraft: SourceNoteDraft) {
  return isSameSourceNoteDraft(savedDraft, projectDraft) ? draft : projectDraft;
}
