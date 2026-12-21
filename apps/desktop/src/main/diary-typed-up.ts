/**
 * When a diary entry counts as typed up (= „abgetippt“, `DiaryEntry.isTypedUp`): set by the change that decides it
 * (`patchDiaryEntry` in `diary.ts`) or said outright (channel `diary:set-typed-up`).
 */
import type { DiaryEntry, Id, ProjectStore } from "@feldspur/core";
import type { DiaryPatch } from "../shared/api.ts";

/**
 * Whether a patch decides how much of the entry stands as text (= „abgetippt“): it chooses “scan”, or it touches form
 * or text and the form chosen then has text. Emptying the text decides nothing, and takes nothing back either.
 *
 * @param patchedDiaryEntry The entry with the patch applied.
 */
export function isTypedUpByPatch(patch: DiaryPatch, patchedDiaryEntry: DiaryEntry): boolean {
  if (patch.mode === undefined && patch.shortText === undefined && patch.fullText === undefined) return false;
  if (patchedDiaryEntry.mode === "scan") return patch.mode === "scan";
  return (patchedDiaryEntry.mode === "short" ? patchedDiaryEntry.shortText : patchedDiaryEntry.fullText).trim() !== "";
}

/** Say whether an entry counts as typed up (= „abgetippt“), whatever its form and text. Returns the session id. */
export function setDiaryEntryTypedUp(store: ProjectStore, diaryEntryId: Id, isTypedUp: boolean): Id {
  return store.updateDiaryEntry(diaryEntryId, { isTypedUp }).sessionId;
}
