/**
 * Saying outright that a diary entry counts as typed up (= „abgetippt“, `DiaryEntry.isTranscribed`; channel
 * `diary:set-transcribed`). What a change of entry mode or text makes of it decides `shared/diary-transcribed.ts`.
 */
import type { Id, ProjectStore } from "@feldspur/core";

/**
 * Say whether an entry counts as typed up (= „abgetippt“), whatever its entry mode and text. Returns the session id.
 */
export function setDiaryEntryTranscribed(store: ProjectStore, diaryEntryId: Id, isTranscribed: boolean): Id {
  return store.updateDiaryEntry(diaryEntryId, { isTranscribed }).sessionId;
}
