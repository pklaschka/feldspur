/**
 * The order in which the room “Transkription” leads through typing up (“Nächster Eintrag”, “Danach:”), what counts as
 * done, and where an entry stands in it. Pure calculation from the session's view, tested in
 * `apps/desktop/test/renderer/rooms/transcription/diary/room-transcription-diary-transcription-order.test.ts`.
 */
import type { DiaryEntryView, SessionView } from "../../../../shared/api/index.ts";
import { findMainScanIdOfDiaryEntry } from "../../../model/index.ts";

/** The items before and after one, and where “Nächster Eintrag” leads from it. */
export interface DiaryTranscriptionNeighbours {
  previousDiaryEntry: DiaryEntryView | null;
  /** The item after it in the order; `null` at the end. */
  followingDiaryEntry: DiaryEntryView | null;
  /**
   * Where “Nächster Eintrag” leads: the item after it, at the end of the order the first item not typed up; `null`
   * when there is no other item to go to.
   */
  nextDiaryEntry: DiaryEntryView | null;
  /** “Nächster Eintrag” leads back from the end of the order to the first item not typed up. */
  isNextDiaryEntryWrapped: boolean;
  /** The two items after it (“Danach:”). */
  upcomingDiaryEntries: DiaryEntryView[];
}

/**
 * The groups the items come in, each with its place in the order. The design (`text-tagebuch`, “Danach: T-02 · 3 …,
 * K 2 Lageplan”) leads through the entries first and reaches the context items after them; within a group the
 * reading order holds. This table is the one place to change that.
 */
const DIARY_TRANSCRIPTION_GROUPS = {
  /** Entries “Mit Uhrzeit” and their margin notes that have a frame on a scan. */
  framedDiaryEntry: { rank: 0 },
  /** Context items framed on a scan. */
  framedContext: { rank: 1 },
  /** Entries without a scan. */
  diaryEntryWithoutScan: { rank: 2 },
  /** Context items that are a text without a scan. */
  contextWithoutScan: { rank: 3 },
} as const satisfies Record<string, { rank: number }>;

/** The group of an item: a key of `DIARY_TRANSCRIPTION_GROUPS`. */
type DiaryTranscriptionGroup = keyof typeof DIARY_TRANSCRIPTION_GROUPS;

/**
 * All diary entries and context items with an entry, in the order typing up leads through them: the entries on scans
 * in reading order (scan, scan page, then place on it; a margin note directly after its entry), the context items
 * framed on scans in the same order, then entries without a scan, then context texts without a scan.
 */
export function getDiaryTranscriptionOrder(sessionView: Pick<SessionView, "diaryEntries">): DiaryEntryView[] {
  const diaryEntryById = new Map(sessionView.diaryEntries.map((diaryEntry) => [diaryEntry.id, diaryEntry]));
  /** The entry whose place in the reading order an item takes: for a margin note the entry it belongs to. */
  const getPlaceGivingDiaryEntry = (diaryEntry: DiaryEntryView) =>
    (diaryEntry.marginNoteOfDiaryEntryId !== null && diaryEntryById.get(diaryEntry.marginNoteOfDiaryEntryId)) ||
    diaryEntry;
  const getSortKey = (diaryEntry: DiaryEntryView) => {
    const placeGivingDiaryEntry = getPlaceGivingDiaryEntry(diaryEntry);
    return [
      DIARY_TRANSCRIPTION_GROUPS[getDiaryTranscriptionGroup(placeGivingDiaryEntry)].rank,
      // The running number follows the reading order: scan, scan page and place on it.
      placeGivingDiaryEntry.diaryEntryNumberInSession,
      // A margin note after its entry, several in their own order.
      placeGivingDiaryEntry === diaryEntry ? 0 : 1,
      diaryEntry.diaryEntryNumberInSession,
    ];
  };
  const compareSortKeys = (a: readonly number[], b: readonly number[]) => {
    const firstDifferentIndex = a.findIndex((sortValue, sortValueIndex) => sortValue !== b[sortValueIndex]);
    return firstDifferentIndex < 0 ? 0 : a[firstDifferentIndex]! - b[firstDifferentIndex]!;
  };
  return sessionView.diaryEntries
    .map((diaryEntry) => ({ diaryEntry, sortKey: getSortKey(diaryEntry) }))
    .toSorted((a, b) => compareSortKeys(a.sortKey, b.sortKey))
    .map(({ diaryEntry }) => diaryEntry);
}

/** Whether an entry is a context text with neither a title nor a word in it. */
export function isEmptyContextText(diaryEntry: DiaryEntryView) {
  return isContextTextWithoutScan(diaryEntry) && diaryEntry.title.trim() === "" && diaryEntry.fullText.trim() === "";
}

/** Whether the tally counts anything at all; context texts without a scan do not count. */
export function hasCountedDiaryEntry(diaryTranscriptionOrder: readonly DiaryEntryView[]): boolean {
  return diaryTranscriptionOrder.some((candidate) => !isContextTextWithoutScan(candidate));
}

/** The first item not typed up after the open entry in the order; none after it: the first one before it. */
export function findNextUntranscribedDiaryEntry(
  diaryTranscriptionOrder: readonly DiaryEntryView[],
  otherUntranscribedDiaryEntries: readonly DiaryEntryView[],
  diaryEntryId: string,
): DiaryEntryView | null {
  const diaryEntryIndex = diaryTranscriptionOrder.findIndex((candidate) => candidate.id === diaryEntryId);
  return (
    otherUntranscribedDiaryEntries.find((candidate) => diaryTranscriptionOrder.indexOf(candidate) > diaryEntryIndex) ??
    otherUntranscribedDiaryEntries[0] ??
    null
  );
}

/** Whether an entry is a context item (it stands in the session transcript without a time). */
export function isContextDiaryEntry(diaryEntry: DiaryEntryView) {
  return diaryEntry.diaryEntryKind === "context";
}

/** Whether an entry is a context item that is only a text, without a scan (“Kontext schreiben, ohne Scan”). */
export function isContextTextWithoutScan(diaryEntry: DiaryEntryView) {
  return isContextDiaryEntry(diaryEntry) && diaryEntry.frames.length === 0;
}

/** The items that still wait to be typed up, in order. */
export function getUntranscribedDiaryEntries(diaryTranscriptionOrder: readonly DiaryEntryView[]): DiaryEntryView[] {
  return diaryTranscriptionOrder.filter((diaryEntry) => isCountedForDone(diaryEntry) && !diaryEntry.isTranscribed);
}

/**
 * Whether the room's work in a session is done: there is at least one diary entry or context item framed on a scan,
 * and all of them are typed up (“Nur Scan”, chosen deliberately, counts). Then “Weiter zur Vorschau” is the header's
 * main button. Recordings without lines do not hold it up: transcribing is voluntary.
 */
export function isTranscriptionWorkDone(sessionView: Pick<SessionView, "diaryEntries">): boolean {
  const countedDiaryEntries = sessionView.diaryEntries.filter(isCountedForDone);
  return countedDiaryEntries.length > 0 && countedDiaryEntries.every((diaryEntry) => diaryEntry.isTranscribed);
}

/** The neighbours of an entry in the order; an entry that is not part of it has none. */
export function getDiaryTranscriptionNeighbours(
  diaryTranscriptionOrder: readonly DiaryEntryView[],
  diaryEntryId: string,
): DiaryTranscriptionNeighbours {
  const diaryEntryIndex = diaryTranscriptionOrder.findIndex((candidate) => candidate.id === diaryEntryId);
  const followingDiaryEntry = diaryTranscriptionOrder[diaryEntryIndex + 1] ?? null;
  const firstOtherUntranscribedDiaryEntry =
    getUntranscribedDiaryEntries(diaryTranscriptionOrder).find((candidate) => candidate.id !== diaryEntryId) ?? null;
  return {
    previousDiaryEntry: diaryEntryIndex > 0 ? diaryTranscriptionOrder[diaryEntryIndex - 1]! : null,
    followingDiaryEntry: diaryEntryIndex < 0 ? null : followingDiaryEntry,
    nextDiaryEntry: diaryEntryIndex < 0 ? null : (followingDiaryEntry ?? firstOtherUntranscribedDiaryEntry),
    isNextDiaryEntryWrapped:
      diaryEntryIndex >= 0 && followingDiaryEntry === null && firstOtherUntranscribedDiaryEntry !== null,
    upcomingDiaryEntries:
      diaryEntryIndex < 0 ? [] : diaryTranscriptionOrder.slice(diaryEntryIndex + 1, diaryEntryIndex + 3),
  };
}

/**
 * The entries of an entry's scan (for one without a scan, all without one) in reading order, without context items:
 * what “Eintrag 2 von 3” counts.
 */
export function getDiaryEntriesOfScan(
  { sources, diaryEntries }: Pick<SessionView, "sources" | "diaryEntries">,
  diaryEntry: DiaryEntryView,
): DiaryEntryView[] {
  const scanId = findMainScanIdOfDiaryEntry(sources, diaryEntry);
  return diaryEntries.filter(
    (candidate) => !isContextDiaryEntry(candidate) && findMainScanIdOfDiaryEntry(sources, candidate) === scanId,
  );
}

/**
 * Which of the entries of its scan an entry is (“Eintrag 2 von 3”), by the same count as its label (“T-02 · 2”): in
 * reading order, without context items. A margin note keeps the number of its place on the scan page, though typing up
 * leads to it right after its entry.
 */
export function getDiaryEntryPlaceOnScan(
  sessionView: Pick<SessionView, "sources" | "diaryEntries">,
  diaryEntry: DiaryEntryView,
): { diaryEntryNumberOnScan: number; diaryEntryCountOnScan: number } {
  const diaryEntriesOfScan = getDiaryEntriesOfScan(sessionView, diaryEntry);
  return {
    diaryEntryNumberOnScan: diaryEntriesOfScan.findIndex((candidate) => candidate.id === diaryEntry.id) + 1,
    diaryEntryCountOnScan: diaryEntriesOfScan.length,
  };
}

function getDiaryTranscriptionGroup(diaryEntry: DiaryEntryView): DiaryTranscriptionGroup {
  const hasFrame = diaryEntry.frames.length > 0;
  if (isContextDiaryEntry(diaryEntry)) return hasFrame ? "framedContext" : "contextWithoutScan";
  return hasFrame ? "framedDiaryEntry" : "diaryEntryWithoutScan";
}

/**
 * Whether an item has to be typed up before the diary counts as done: every entry, and every context item framed on a
 * scan. A context text without a scan is written, not typed up.
 */
function isCountedForDone(diaryEntry: DiaryEntryView) {
  return !isContextTextWithoutScan(diaryEntry);
}
