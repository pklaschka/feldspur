/**
 * The tally of the diary shown once everything is typed up: how much of it is in the session transcript, with text or
 * as its scan. Pure calculation, tested in
 * `apps/desktop/test/renderer/rooms/transcription/diary/room-transcription-diary-transcription-order.test.ts`.
 */
import type { DiaryEntryView, SessionView } from "../../../../../shared/api/index.ts";
import { isContextDiaryEntry } from "../diaryTranscriptionOrder.ts";

/** What is in the session transcript once the diary is typed up (“9 Einträge …, 7 mit Text, 2 als Scan.”). */
export interface DiaryTranscriptionTally {
  /** Diary entries that are in the session transcript (context items are not counted). */
  diaryEntryCount: number;
  /** Of them, those that appear there with a text (“Kurzform” or “Volltext”). */
  withTextCount: number;
  /** Of them, those that appear there as their scan alone (“Nur Scan”). */
  scanOnlyCount: number;
  /** Diary entries that are not in the session transcript, because they have no time (`isInSessionTranscript`). */
  untimedCount: number;
  /** Context items, counted apart (“, dazu 2 Kontextstücke”). */
  contextCount: number;
}

/** The tally of the session's diary for the sentence after “Fertig”. */
export function getDiaryTranscriptionTally(
  sessionView: Pick<SessionView, "diaryEntries" | "context">,
): DiaryTranscriptionTally {
  const ownDiaryEntries = sessionView.diaryEntries.filter((diaryEntry) => !isContextDiaryEntry(diaryEntry));
  const countedDiaryEntries = ownDiaryEntries.filter((diaryEntry) => isInSessionTranscript(sessionView, diaryEntry));
  const scanOnlyCount = countedDiaryEntries.filter((diaryEntry) => diaryEntry.diaryEntryMode === "scan").length;
  return {
    diaryEntryCount: countedDiaryEntries.length,
    withTextCount: countedDiaryEntries.length - scanOnlyCount,
    scanOnlyCount,
    untimedCount: ownDiaryEntries.length - countedDiaryEntries.length,
    contextCount: sessionView.context.length,
  };
}

/**
 * Whether an entry is in the session transcript: a context item always, a diary entry once it has a time, a margin note
 * with its entry.
 */
export function isInSessionTranscript(
  sessionView: Pick<SessionView, "diaryEntries">,
  diaryEntry: DiaryEntryView,
): boolean {
  if (isContextDiaryEntry(diaryEntry)) return true;
  const timedDiaryEntry =
    diaryEntry.marginNoteOfDiaryEntryId === null
      ? diaryEntry
      : sessionView.diaryEntries.find((candidate) => candidate.id === diaryEntry.marginNoteOfDiaryEntryId);
  return (timedDiaryEntry?.notedAtPlainTimeString ?? null) !== null;
}
