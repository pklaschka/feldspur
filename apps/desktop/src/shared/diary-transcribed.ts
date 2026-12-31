/**
 * When a diary entry counts as typed up (= „abgetippt“, `DiaryEntry.isTranscribed`): decided by the change of entry
 * mode or text itself. The main process stores it (`main/diary/diary.ts`), and the diary transcription sheet and the
 * stand-ins of gallery and tests foresee it with the same rule.
 */
import type { DiaryEntry } from "@feldspur/core/model";
import type { DiaryEntryPatch } from "./api/index.ts";

/** What of an entry decides whether it counts as typed up. */
export type DiaryEntryForm = Pick<DiaryEntry, "diaryEntryMode" | "shortText" | "fullText" | "isTranscribed">;

/**
 * Whether an entry counts as typed up once a patch is applied. “Nur Scan” (`scan`) chosen makes it so, and so does
 * text in the entry mode it then has. Changing to an entry mode without text takes it back: nothing of the entry is
 * typed up in that entry mode yet. Emptying the text of the entry mode it already has changes nothing.
 *
 * @param diaryEntry The entry before the patch.
 */
export function isTranscribedAfterPatch(diaryEntry: DiaryEntryForm, patch: DiaryEntryPatch): boolean {
  if (patch.diaryEntryMode === undefined && patch.shortText === undefined && patch.fullText === undefined)
    return diaryEntry.isTranscribed;
  const diaryEntryMode = patch.diaryEntryMode ?? diaryEntry.diaryEntryMode;
  if (diaryEntryMode === "scan") return patch.diaryEntryMode === "scan" || diaryEntry.isTranscribed;
  const text =
    diaryEntryMode === "short" ? (patch.shortText ?? diaryEntry.shortText) : (patch.fullText ?? diaryEntry.fullText);
  if (text.trim() !== "") return true;
  return diaryEntry.isTranscribed && diaryEntryMode === diaryEntry.diaryEntryMode;
}
