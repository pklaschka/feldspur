/**
 * What is typed in the diary transcription sheet and not saved yet, and the change that saves it. Pure calculation,
 * tested in `apps/desktop/test/renderer/rooms/transcription/diary/room-transcription-diary-draft.test.ts`.
 */
import type { DiaryEntryMode, DiaryEntryPatch, DiaryEntryView } from "../../../../../shared/api/index.ts";

/** The fields of a diary entry the diary transcription sheet changes. */
export interface DiaryEntryDraft {
  /** The entry mode chosen under “Wie viel tippst du ab?”. */
  diaryEntryMode: DiaryEntryMode;
  shortText: string;
  fullText: string;
  /** Title as a context item; stays empty for an entry that is none. */
  title: string;
}

/** What of an entry the project can change under an open sheet: the fields of the draft, and whether it is typed up. */
export type SavedDiaryEntryState = DiaryEntryDraft & Pick<DiaryEntryView, "isTranscribed">;

/** The entry mode a new entry has before anyone chose: its scan alone. */
const UNTOUCHED_DIARY_ENTRY_MODE: DiaryEntryMode = "scan";

/** The fields of the draft that are typed text. */
const DRAFT_TEXT_FIELDS = {
  /** The summary, shown with “Kurzform”. */
  shortText: true,
  /** The whole text, shown with “Volltext”. */
  fullText: true,
  /** The title of a context item. */
  title: true,
} as const satisfies Record<string, true>;

/** A typed field of the draft: a key of `DRAFT_TEXT_FIELDS`. */
export type DraftTextField = keyof typeof DRAFT_TEXT_FIELDS;

/** The text field of the draft an entry mode shows; `null` for “Nur Scan”, which has none. */
export const TEXT_FIELD_BY_DIARY_ENTRY_MODE = {
  scan: null,
  short: "shortText",
  full: "fullText",
} as const satisfies Record<DiaryEntryMode, DraftTextField | null>;

/** The fields of the draft as the project holds them. */
export function getSavedDiaryEntryDraft(diaryEntry: DiaryEntryView): DiaryEntryDraft {
  return {
    diaryEntryMode: diaryEntry.diaryEntryMode,
    shortText: diaryEntry.shortText,
    fullText: diaryEntry.fullText,
    title: diaryEntry.title,
  };
}

/** Whether two drafts say the same in every field. */
export function isSameDiaryEntryDraft(one: DiaryEntryDraft, other: DiaryEntryDraft) {
  return (
    one.diaryEntryMode === other.diaryEntryMode &&
    one.title === other.title &&
    one.shortText === other.shortText &&
    one.fullText === other.fullText
  );
}

/**
 * The entry mode the sheet shows before a choice. An entry nobody touched (not typed up, still “Nur Scan”, no text)
 * opens with “Volltext” and an empty field, although the project still says “Nur Scan”: one starts typing at once, and
 * “Nur Scan” is a deliberate click.
 */
export function getShownDiaryEntryMode(diaryEntry: DiaryEntryView): DiaryEntryMode {
  const isUntouched =
    !diaryEntry.isTranscribed &&
    diaryEntry.diaryEntryMode === UNTOUCHED_DIARY_ENTRY_MODE &&
    diaryEntry.shortText === "" &&
    diaryEntry.fullText === "";
  return isUntouched ? "full" : diaryEntry.diaryEntryMode;
}

/**
 * The change that brings the project to the draft.
 *
 * @param saved The fields as the project holds them.
 * @param isDiaryEntryModeChosen The entry mode was chosen by a click since the sheet opened: “Nur Scan” is then saved
 * even where the
 *   project already says so, because the choice is what makes the entry count as typed up.
 * @param isTranscribed Whether the entry counts as typed up in the project.
 * @returns The fields to send, or `null` when the project already holds the draft. A changed text always takes the
 *   entry mode along, so the main process sees text and entry mode together.
 */
export function getDiaryEntryPatch(
  draft: DiaryEntryDraft,
  saved: DiaryEntryDraft,
  isDiaryEntryModeChosen: boolean,
  isTranscribed: boolean,
): DiaryEntryPatch | null {
  const patch: DiaryEntryPatch = {};
  if (draft.shortText !== saved.shortText) patch.shortText = draft.shortText;
  if (draft.fullText !== saved.fullText) patch.fullText = draft.fullText;
  const hasTextChange = patch.shortText !== undefined || patch.fullText !== undefined;
  const isChosenDiaryEntryModeNew =
    isDiaryEntryModeChosen &&
    (draft.diaryEntryMode !== saved.diaryEntryMode || (draft.diaryEntryMode === "scan" && !isTranscribed));
  if (hasTextChange || isChosenDiaryEntryModeNew) patch.diaryEntryMode = draft.diaryEntryMode;
  if (draft.title !== saved.title) patch.title = draft.title;
  return Object.keys(patch).length > 0 ? patch : null;
}

/**
 * Whether going on from the entry leaves it typed up once the draft is saved: the entry mode shown has a text, or it is
 * “Nur Scan” (shown as chosen, so going on confirms it), or the entry is typed up already and stays in its entry mode
 * (changing to an entry mode without text takes it back, `shared/diary-transcribed.ts`).
 */
export function isTranscribedAfterSaving(
  draft: DiaryEntryDraft,
  diaryEntry: Pick<DiaryEntryView, "diaryEntryMode" | "isTranscribed">,
): boolean {
  const textField = TEXT_FIELD_BY_DIARY_ENTRY_MODE[draft.diaryEntryMode];
  if (textField === null || draft[textField].trim() !== "") return true;
  return diaryEntry.isTranscribed && draft.diaryEntryMode === diaryEntry.diaryEntryMode;
}

/** What the project holds of an entry that the sheet follows. */
export function getSavedDiaryEntryState(diaryEntry: DiaryEntryView): SavedDiaryEntryState {
  return {
    ...getSavedDiaryEntryDraft(diaryEntry),
    isTranscribed: diaryEntry.isTranscribed,
  };
}
