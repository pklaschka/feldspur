/**
 * Margin notes (= „Randnotizen“): diary entries without a time of their own that belong to an entry with a time
 * (`DiaryEntry.marginNoteOfDiaryEntryId`). The rules that end what a margin note belongs to (deleting its entry in
 * `diary.ts`, making it context in `context.ts`, changing its kind in `diary.ts`) share `releaseMarginNotes`; changing
 * an entry into a margin note finds the entry it belongs to with `findMarginNoteHost`.
 */
import type { Id, ProjectStore } from "@feldspur/core";

/**
 * The margin notes of an entry become entries “Mit Uhrzeit” (timed) of their own again, still without a time, so they
 * count as open. Called before the entry is deleted or stops being an entry with a time. Does nothing for an entry
 * without margin notes.
 */
export function releaseMarginNotes(store: ProjectStore, diaryEntryId: Id): void {
  const { sessionId } = store.getDiaryEntry(diaryEntryId);
  for (const marginNote of store.listDiaryEntries(sessionId))
    if (marginNote.marginNoteOfDiaryEntryId === diaryEntryId)
      store.updateDiaryEntry(marginNote.id, { marginNoteOfDiaryEntryId: null, notedAtPlainDateTimeMs: null });
}

/** A frame as far as its place on a scan page counts: the page it lies on and its box (relative, 0 … 1). */
type PlacedFrame = { scanId: Id; scanPageIndex: number; x: number; y: number; width: number; height: number };

/**
 * The entry a new margin note belongs to when nobody names one: the entry “Mit Uhrzeit” (timed) with a frame closest
 * to the note's first frame on the same scan page, otherwise the timed entry before it in reading order, otherwise
 * (a note before every timed entry, such as on the first scan page) the timed entry after it. The card offers
 * “Randnotiz” as soon as the session has any timed entry, so there is one whenever it can be chosen.
 *
 * @param diaryEntriesInReadingOrder The session's entries in reading order, each with its frames placed on scan pages.
 * @returns null if there is no timed entry to belong to.
 */
export function findMarginNoteHost<T extends { id: Id; isTimed: boolean; frames: readonly PlacedFrame[] }>(
  diaryEntriesInReadingOrder: readonly T[],
  marginNoteId: Id,
): T | null {
  const marginNoteIndex = diaryEntriesInReadingOrder.findIndex((candidate) => candidate.id === marginNoteId);
  const noteFrame = diaryEntriesInReadingOrder[marginNoteIndex]?.frames[0];
  const candidates = diaryEntriesInReadingOrder.filter(
    (candidate) => candidate.isTimed && candidate.id !== marginNoteId,
  );
  const nearbyCandidates = noteFrame
    ? candidates.flatMap((candidate) =>
        candidate.frames
          .filter((frame) => frame.scanId === noteFrame.scanId && frame.scanPageIndex === noteFrame.scanPageIndex)
          .map((frame) => ({ candidate, gap: getFrameGap(frame, noteFrame) })),
      )
    : [];
  const nearest = nearbyCandidates.toSorted((a, b) => a.gap - b.gap)[0];
  if (nearest) return nearest.candidate;
  return (
    diaryEntriesInReadingOrder.slice(0, marginNoteIndex).findLast((candidate) => candidates.includes(candidate)) ??
    diaryEntriesInReadingOrder.slice(marginNoteIndex + 1).find((candidate) => candidates.includes(candidate)) ??
    null
  );
}

/** The gap between two frames on the same page; 0 if they touch or overlap. */
function getFrameGap(frameA: PlacedFrame, frameB: PlacedFrame): number {
  const gapX = Math.max(0, frameA.x - (frameB.x + frameB.width), frameB.x - (frameA.x + frameA.width));
  const gapY = Math.max(0, frameA.y - (frameB.y + frameB.height), frameB.y - (frameA.y + frameA.height));
  return Math.hypot(gapX, gapY);
}
