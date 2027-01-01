/**
 * The times of a session that were typed by hand and mean a time of day on the session's day: they move with the day
 * when it changes, by hand (`session.ts`), from the day a session was created on to that of its material
 * (`material-date.ts`), or with their file into another session (`session-move.ts`). Without Electron.
 */
import type { DiaryEntry, Id, ProjectStore, TimeEvidence } from "@feldspur/core";
import { addDays } from "@feldspur/core/time";

/** The times typed by hand in a session, as `listTypedTimes` found them. */
export interface TypedTimes {
  evidence: readonly TimeEvidence[];
  /** The diary entries with a noted-at time. */
  diaryEntries: readonly DiaryEntry[];
}

/**
 * Every time entered by hand in the session: time evidence (see `followsSessionDate`) and noted-at times in the diary.
 */
export function listTypedTimes(store: ProjectStore, sessionId: Id): TypedTimes {
  return {
    evidence: store.listEvidence(sessionId).filter(followsSessionDate),
    diaryEntries: store.listDiaryEntries(sessionId).filter((diaryEntry) => diaryEntry.notedAtPlainDateTimeMs !== null),
  };
}

/** The time evidence of the session whose date is still unknown (`TimeEvidence.isDateUnknown`). */
export function listTimeEvidencesWithUnknownDate(store: ProjectStore, sessionId: Id): TimeEvidence[] {
  return store.listEvidence(sessionId).filter((evidence) => evidence.isDateUnknown);
}

/** Moves typed times by whole days, counted from where they were when they were listed. */
export function moveTypedTimesByDays(store: ProjectStore, typedTimes: TypedTimes, dayCount: number): void {
  if (dayCount === 0) return;
  for (const evidence of typedTimes.evidence)
    store.updateEvidenceTime(evidence.id, addDays(evidence.plainDateTimeMs, dayCount));
  for (const { id, notedAtPlainDateTimeMs } of typedTimes.diaryEntries) {
    if (notedAtPlainDateTimeMs !== null)
      store.updateDiaryEntry(id, { notedAtPlainDateTimeMs: addDays(notedAtPlainDateTimeMs, dayCount) });
  }
}

/**
 * Does this evidence's time depend on the session date? Times set by hand and announced times yes; a check only if it
 * followed one of those or was made while the date was unknown. A checked position from metadata or file name stays on
 * the file's day.
 */
function followsSessionDate(evidence: TimeEvidence): boolean {
  if (evidence.isDateUnknown) return true;
  if (evidence.evidenceKind === "manual" || evidence.evidenceKind === "spoken") return true;
  const basis = evidence.evidenceKind === "checked" ? evidence.decision?.placementBasisKind : undefined;
  return basis === "manual" || basis === "spoken";
}
