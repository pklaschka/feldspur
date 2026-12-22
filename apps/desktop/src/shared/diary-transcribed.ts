/**
 * When a diary entry counts as typed up (= „abgetippt“, `DiaryEntry.isTranscribed`): decided by the change of form or
 * text itself. The main process stores it (`main/diary.ts`), and the diary transcription sheet and the stand-ins of
 * gallery and tests foresee it with the same rule.
 */
import type { DiaryEntry } from "@feldspur/core/model";
import type { DiaryPatch } from "./api.ts";

/** What of an entry decides whether it counts as typed up. */
export type DiaryEntryForm = Pick<DiaryEntry, "mode" | "shortText" | "fullText" | "isTranscribed">;

/**
 * Whether an entry counts as typed up once a patch is applied. “Nur Scan” (`scan`) chosen makes it so, and so does
 * text in the form it then has. Changing to a form without text takes it back: nothing of the entry is typed up in
 * that form yet. Emptying the text of the form it already has changes nothing.
 *
 * @param diaryEntry The entry before the patch.
 */
export function isTranscribedAfterPatch(diaryEntry: DiaryEntryForm, patch: DiaryPatch): boolean {
  if (patch.mode === undefined && patch.shortText === undefined && patch.fullText === undefined)
    return diaryEntry.isTranscribed;
  const mode = patch.mode ?? diaryEntry.mode;
  if (mode === "scan") return patch.mode === "scan" || diaryEntry.isTranscribed;
  const text = mode === "short" ? (patch.shortText ?? diaryEntry.shortText) : (patch.fullText ?? diaryEntry.fullText);
  if (text.trim() !== "") return true;
  return diaryEntry.isTranscribed && mode === diaryEntry.mode;
}
