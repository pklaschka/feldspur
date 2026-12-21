/**
 * The order in which the room “Transkription” leads through typing up (“Nächster Eintrag”, “Danach:”), what counts as
 * done, and the tally shown once everything is typed up. Pure calculation from the session's view, tested in
 * `apps/desktop/test/room-transcription-typing-up-order.test.ts`.
 */
import type { DiaryEntryView, SessionView } from "../../../../shared/api.ts";

/** One stop on the way through typing up: a diary entry, or a context item that has an entry. */
export interface TypingUpStop {
  diaryEntry: DiaryEntryView;
}

/**
 * The groups the stops come in, each with its place in the order. The design (`text-tagebuch`, “Danach: T-02 · 3 …,
 * K 2 Lageplan”) leads through the entries first and reaches the context items after them; within a group the
 * reading order holds. This table is the one place to change that.
 */
const TYPING_UP_GROUPS = {
  /** Entries „Mit Uhrzeit“ and their margin notes that have a frame on a scan. */
  framedDiaryEntry: { rank: 0 },
  /** Context items framed on a scan. */
  framedContext: { rank: 1 },
  /** Entries without a scan. */
  diaryEntryWithoutScan: { rank: 2 },
  /** Context items that are a text without a scan. */
  contextWithoutScan: { rank: 3 },
} as const satisfies Record<string, { rank: number }>;

/** The group of a stop: a key of `TYPING_UP_GROUPS`. */
type TypingUpGroup = keyof typeof TYPING_UP_GROUPS;

/** Whether an entry is a context item (it stands in the session transcript without a time). */
export const isContextDiaryEntry = (diaryEntry: DiaryEntryView) => diaryEntry.kind === "context";

/** Whether an entry is a context item that is only a text, without a scan (“Kontext schreiben, ohne Scan”). */
export const isContextTextWithoutScan = (diaryEntry: DiaryEntryView) =>
  isContextDiaryEntry(diaryEntry) && diaryEntry.frames.length === 0;

function getTypingUpGroup(diaryEntry: DiaryEntryView): TypingUpGroup {
  const hasFrame = diaryEntry.frames.length > 0;
  if (isContextDiaryEntry(diaryEntry)) return hasFrame ? "framedContext" : "contextWithoutScan";
  return hasFrame ? "framedDiaryEntry" : "diaryEntryWithoutScan";
}

/**
 * All diary entries and context items with an entry, in the order typing up leads through them: the entries on scans
 * in reading order (scan, scan page, then place on it; a margin note directly after its entry), the context items
 * framed on scans in the same order, then entries without a scan, then context texts without a scan.
 */
export function getTypingUpOrder(sessionView: Pick<SessionView, "sources" | "diaryEntries">): TypingUpStop[] {
  const scanIndexBySourceId = new Map(sessionView.sources.map((source, sourceIndex) => [source.id, sourceIndex]));
  const diaryEntryById = new Map(sessionView.diaryEntries.map((diaryEntry) => [diaryEntry.id, diaryEntry]));
  /** The entry whose place in the reading order a stop takes: for a margin note the entry it belongs to. */
  const getPlaceGivingDiaryEntry = (diaryEntry: DiaryEntryView) =>
    (diaryEntry.marginNoteOfDiaryEntryId !== null && diaryEntryById.get(diaryEntry.marginNoteOfDiaryEntryId)) ||
    diaryEntry;
  const getSortKey = (diaryEntry: DiaryEntryView) => {
    const placeGivingDiaryEntry = getPlaceGivingDiaryEntry(diaryEntry);
    const firstFrame = placeGivingDiaryEntry.frames[0];
    return [
      TYPING_UP_GROUPS[getTypingUpGroup(placeGivingDiaryEntry)].rank,
      firstFrame ? (scanIndexBySourceId.get(firstFrame.sourceId) ?? Infinity) : 0,
      firstFrame?.scanPageIndex ?? 0,
      // The running number follows scan page and place on it.
      placeGivingDiaryEntry.number,
      // A margin note after its entry, several in their own order.
      placeGivingDiaryEntry === diaryEntry ? 0 : 1,
      diaryEntry.number,
    ];
  };
  const compareSortKeys = (a: readonly number[], b: readonly number[]) => {
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! - b[i]!;
    return 0;
  };
  return sessionView.diaryEntries
    .map((diaryEntry) => ({ diaryEntry, sortKey: getSortKey(diaryEntry) }))
    .toSorted((a, b) => compareSortKeys(a.sortKey, b.sortKey))
    .map(({ diaryEntry }) => ({ diaryEntry }));
}

/**
 * Whether a stop has to be typed up before the diary counts as done: every entry, and every context item framed on a
 * scan. A context text without a scan is written, not typed up.
 */
const isCountedForDone = (diaryEntry: DiaryEntryView) => !isContextTextWithoutScan(diaryEntry);

/** The stops that still wait to be typed up, in order. */
export function getOpenTypingUpStops(typingUpOrder: readonly TypingUpStop[]): TypingUpStop[] {
  return typingUpOrder.filter(({ diaryEntry }) => isCountedForDone(diaryEntry) && !diaryEntry.isTypedUp);
}

/**
 * Whether the room's work in a session is done: there is at least one diary entry or context item framed on a scan,
 * and all of them are typed up (“Nur Scan”, chosen deliberately, counts). Then “Weiter zur Vorschau” is the header's
 * main button. Recordings without lines do not hold it up: transcribing is voluntary.
 */
export function isTranscriptionWorkDone(sessionView: Pick<SessionView, "diaryEntries">): boolean {
  const countedDiaryEntries = sessionView.diaryEntries.filter(isCountedForDone);
  return countedDiaryEntries.length > 0 && countedDiaryEntries.every((diaryEntry) => diaryEntry.isTypedUp);
}

/** The stops before and after one, and where “Nächster Eintrag” leads from it. */
export interface TypingUpNeighbors {
  previousStop: TypingUpStop | null;
  /** The stop after it in the order; `null` at the end. */
  followingStop: TypingUpStop | null;
  /**
   * Where “Nächster Eintrag” leads: the stop after it, at the end of the order the first stop not typed up; `null`
   * when there is no other stop to go to.
   */
  nextStop: TypingUpStop | null;
  /** “Nächster Eintrag” leads back from the end of the order to the first stop not typed up. */
  isNextStopWrapped: boolean;
  /** The two stops after it (“Danach:”). */
  upcomingStops: TypingUpStop[];
}

/** The neighbours of an entry in the order; an entry that is not part of it has none. */
export function getTypingUpNeighbors(typingUpOrder: readonly TypingUpStop[], diaryEntryId: string): TypingUpNeighbors {
  const stopIndex = typingUpOrder.findIndex((stop) => stop.diaryEntry.id === diaryEntryId);
  const followingStop = typingUpOrder[stopIndex + 1] ?? null;
  const firstOtherOpenStop =
    getOpenTypingUpStops(typingUpOrder).find((stop) => stop.diaryEntry.id !== diaryEntryId) ?? null;
  return {
    previousStop: stopIndex > 0 ? typingUpOrder[stopIndex - 1]! : null,
    followingStop: stopIndex < 0 ? null : followingStop,
    nextStop: stopIndex < 0 ? null : (followingStop ?? firstOtherOpenStop),
    isNextStopWrapped: stopIndex >= 0 && followingStop === null && firstOtherOpenStop !== null,
    upcomingStops: stopIndex < 0 ? [] : typingUpOrder.slice(stopIndex + 1, stopIndex + 3),
  };
}

/** What stands in the session transcript once the diary is typed up (“9 Einträge …, 7 mit Text, 2 als Scan.”). */
export interface TypedUpTally {
  /** Diary entries (context items are not counted). */
  diaryEntryCount: number;
  /** Of them, those that stand there with a text (“Kurzform” or “Volltext”). */
  withTextCount: number;
  /** Of them, those that stand there as their scan alone (“Nur Scan”). */
  scanOnlyCount: number;
  /** Context items, counted apart (“, dazu 2 Kontextstücke”). */
  contextCount: number;
}

/** The tally of the session's diary for the sentence after “Fertig”. */
export function getTypedUpTally(sessionView: Pick<SessionView, "diaryEntries" | "context">): TypedUpTally {
  const countedDiaryEntries = sessionView.diaryEntries.filter((diaryEntry) => !isContextDiaryEntry(diaryEntry));
  const scanOnlyCount = countedDiaryEntries.filter((diaryEntry) => diaryEntry.mode === "scan").length;
  return {
    diaryEntryCount: countedDiaryEntries.length,
    withTextCount: countedDiaryEntries.length - scanOnlyCount,
    scanOnlyCount,
    contextCount: sessionView.context.length,
  };
}

/** Where an entry stands among the entries of its scan (“Eintrag 2 von 3”), counted as the list on the left does. */
export function getDiaryEntryPlaceOnScan(
  typingUpOrder: readonly TypingUpStop[],
  diaryEntry: DiaryEntryView,
): { diaryEntryNumberOnScan: number; diaryEntryCountOnScan: number } {
  const scanId = diaryEntry.frames[0]?.sourceId ?? null;
  const diaryEntriesOfScan = typingUpOrder
    .map((stop) => stop.diaryEntry)
    .filter(
      (candidate) => !isContextDiaryEntry(candidate) && (candidate.frames[0]?.sourceId ?? null) === scanId,
    );
  return {
    diaryEntryNumberOnScan: diaryEntriesOfScan.findIndex((candidate) => candidate.id === diaryEntry.id) + 1,
    diaryEntryCountOnScan: diaryEntriesOfScan.length,
  };
}
