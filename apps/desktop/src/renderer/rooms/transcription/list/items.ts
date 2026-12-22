/**
 * What the list on the left of the room “Transkription” shows, computed from the session's view: recordings with the
 * state of their lines, the diary per scan, the context items, and the tally of photos. Pure, tested in
 * `apps/desktop/test/room-transcription-list-items.test.ts`.
 */
import type { ContextView, DiaryEntryView, SessionView, SourceView } from "../../../../shared/api.ts";
import { getMainScanId } from "../../../session/index.ts";
import { getRecordings, type TranscriptionSubject, type TranscriptionSubjectSearch } from "../subject.ts";

/** A recording as a row of the list. */
export interface RecordingListItem {
  source: SourceView;
  /** How many transcript lines the recording has. */
  transcriptLineCount: number;
  /** How many of them were imported and not read yet. */
  unreadImportTranscriptLineCount: number;
  /** How many notes on the file are not ticked off. */
  openNoteCount: number;
  /** The original file is not at its place: the row says “Original fehlt” instead of the count. */
  isOriginalMissing: boolean;
  /**
   * The count is written with its word (“360 Zeilen”): only for the first recording with lines, as in the design; the
   * ones after it show the bare number.
   */
  hasTranscriptLineWord: boolean;
}

/** The session's recordings as rows, in the order of “Material” and the time axis. */
export function getRecordingListItems(
  sessionView: Pick<SessionView, "sources" | "transcriptLines" | "notes">,
): RecordingListItem[] {
  const transcriptLineCountBySourceId = new Map<string, number>();
  const unreadImportTranscriptLineCountBySourceId = new Map<string, number>();
  for (const transcriptLine of sessionView.transcriptLines) {
    transcriptLineCountBySourceId.set(
      transcriptLine.sourceId,
      (transcriptLineCountBySourceId.get(transcriptLine.sourceId) ?? 0) + 1,
    );
    if (transcriptLine.isUnreadImport)
      unreadImportTranscriptLineCountBySourceId.set(
        transcriptLine.sourceId,
        (unreadImportTranscriptLineCountBySourceId.get(transcriptLine.sourceId) ?? 0) + 1,
      );
  }
  const openNoteCountBySourceId = new Map<string, number>();
  for (const note of sessionView.notes)
    if (!note.done) openNoteCountBySourceId.set(note.sourceId, (openNoteCountBySourceId.get(note.sourceId) ?? 0) + 1);
  let isTranscriptLineWordGiven = false;
  return getRecordings(sessionView).map((source) => {
    const transcriptLineCount = transcriptLineCountBySourceId.get(source.id) ?? 0;
    const isOriginalMissing = source.file === "missing";
    const hasTranscriptLineWord = transcriptLineCount > 0 && !isOriginalMissing && !isTranscriptLineWordGiven;
    isTranscriptLineWordGiven ||= hasTranscriptLineWord;
    return {
      source,
      transcriptLineCount,
      unreadImportTranscriptLineCount: unreadImportTranscriptLineCountBySourceId.get(source.id) ?? 0,
      openNoteCount: openNoteCountBySourceId.get(source.id) ?? 0,
      isOriginalMissing,
      hasTranscriptLineWord,
    };
  });
}

/**
 * Whether a recording still waits for its first line: it has none and its original is there. A recording whose
 * original is missing says “Original fehlt” instead and is not counted, as in the design.
 */
const isWithoutTranscriptLines = (recordingListItem: RecordingListItem) =>
  recordingListItem.transcriptLineCount === 0 && !recordingListItem.isOriginalMissing;

/** How many recordings have no line yet (“2 noch ohne Zeilen”). */
export const countRecordingsWithoutTranscriptLines = (recordingListItems: readonly RecordingListItem[]) =>
  recordingListItems.filter(isWithoutTranscriptLines).length;

/**
 * The rows under “Aufnahmen”: all, or only those without lines while the filter is on. The open recording stays in
 * the list under the filter, so the row one is working on does not vanish with its first line.
 *
 * @param openSourceId Id of the recording that is open; `null` for none.
 */
export function filterRecordingListItems(
  recordingListItems: readonly RecordingListItem[],
  isShowingRecordingsWithoutTranscriptLinesOnly: boolean,
  openSourceId: string | null,
): readonly RecordingListItem[] {
  if (!isShowingRecordingsWithoutTranscriptLinesOnly) return recordingListItems;
  return recordingListItems.filter(
    (recordingListItem) => isWithoutTranscriptLines(recordingListItem) || recordingListItem.source.id === openSourceId,
  );
}

/** The diary entries of one scan (or the entries without a scan) as a row of the list. */
export interface DiaryListItem {
  /** The scan; `null` for the row “Ohne Scan”. */
  scan: SourceView | null;
  /** How the pages of the scan are called in the notebook: the first and the last label; `null` where not counted. */
  firstDiaryPageLabel: string | null;
  lastDiaryPageLabel: string | null;
  /** The scan has more than one scan page (a notebook, “Heft”). */
  hasSeveralScanPages: boolean;
  /** The entries of the row in reading order: those with a time and margin notes, context items are not counted. */
  diaryEntries: DiaryEntryView[];
  transcribedDiaryEntryCount: number;
}

/** Whether an entry is typed up in the list's sense; context items have their own section. */
const isCountedDiaryEntry = (diaryEntry: DiaryEntryView) => diaryEntry.kind !== "context";

/**
 * The rows under “Tagebuch”: one per scan that is no further image of a page, in the order of the session, and a last
 * one for entries without a scan if there are any. An entry belongs to the scan of its first frame, also
 * when that lies on a further image of the page.
 */
export function getDiaryListItems(
  sessionView: Pick<SessionView, "sources" | "diaryEntries" | "scanPages">,
): DiaryListItem[] {
  const countedDiaryEntries = sessionView.diaryEntries.filter(isCountedDiaryEntry);
  const getScanId = ({ frames: [firstFrame] }: DiaryEntryView) =>
    firstFrame ? getMainScanId(sessionView.sources, firstFrame.sourceId) : null;
  const createDiaryListItem = (scan: SourceView | null): DiaryListItem => {
    const diaryEntries = countedDiaryEntries.filter((diaryEntry) => getScanId(diaryEntry) === (scan?.id ?? null));
    const scanPages = sessionView.scanPages.filter((scanPage) => scanPage.sourceId === scan?.id);
    // A double page is labelled “2–3”: the row names the first and the last single page.
    const diaryPageLabels = scanPages.flatMap((scanPage) => scanPage.diaryPageLabel?.split(/\s*[-–—]\s*/) ?? []);
    return {
      scan,
      firstDiaryPageLabel: diaryPageLabels[0] ?? null,
      lastDiaryPageLabel: diaryPageLabels.at(-1) ?? null,
      hasSeveralScanPages: scanPages.length > 1,
      diaryEntries,
      transcribedDiaryEntryCount: diaryEntries.filter((diaryEntry) => diaryEntry.isTranscribed).length,
    };
  };
  const scanItems = sessionView.sources
    .filter((source) => source.kind === "diary" && !source.partOf)
    .map((scan) => createDiaryListItem(scan));
  const withoutScanItem = createDiaryListItem(null);
  return withoutScanItem.diaryEntries.length > 0 ? [...scanItems, withoutScanItem] : scanItems;
}

/**
 * The entry a diary row opens: its first entry that is not typed up, otherwise its first; `null` for a scan without
 * entries.
 */
export function findDiaryEntryToOpen(diaryListItem: DiaryListItem): DiaryEntryView | null {
  return (
    diaryListItem.diaryEntries.find((diaryEntry) => !diaryEntry.isTranscribed) ?? diaryListItem.diaryEntries[0] ?? null
  );
}

/** The short label of a context item by its place in the session transcript (“K 2”); the same in every language. */
export const getContextLabel = (context: Pick<ContextView, "position">) => `K ${context.position}`;

/** The address values under which a context item opens: its entry in the diary transcription sheet, or its file. */
export function getContextSubjectSearch(context: ContextView): TranscriptionSubjectSearch {
  if (context.diaryEntryId !== null) return { diaryEntry: context.diaryEntryId };
  return { source: context.sourceId ?? undefined };
}

/** Whether a context item is what the room shows. */
export function isOpenContext(context: ContextView, subject: TranscriptionSubject): boolean {
  if (subject.kind === "diaryEntry") return context.diaryEntryId === subject.diaryEntry.id;
  return subject.kind === "contextFile" && subject.context.key === context.key;
}

/**
 * How many photos of the session have a time, and how many have none (“13 Fotos mit Uhrzeit, 1 ohne”). Photos kept as
 * context do not count: they need no time and stand under “Kontext”.
 */
export function getPhotoTally(sessionView: Pick<SessionView, "sources" | "context">): {
  timedCount: number;
  untimedCount: number;
} {
  const contextSourceIds = new Set(sessionView.context.map((context) => context.sourceId));
  const photos = sessionView.sources.filter(
    (source) => source.kind === "photo" && !source.partOf && !contextSourceIds.has(source.id),
  );
  const timedCount = photos.filter((photo) => photo.startPlainDateTimeMs !== null).length;
  return { timedCount, untimedCount: photos.length - timedCount };
}

/**
 * The position a context item moves to with Alt + arrow.
 *
 * @param position Where it stands now (1 … n).
 * @param contextCount How many context items there are.
 * @returns The new position, or `null` at the end of the list in that direction.
 */
export function findMovedContextPosition(
  position: number,
  contextMoveDirection: ContextMoveDirection,
  contextCount: number,
): number | null {
  const movedPosition = position + CONTEXT_MOVE_DIRECTIONS[contextMoveDirection];
  return movedPosition >= 1 && movedPosition <= contextCount ? movedPosition : null;
}

/** The directions a context item can be moved in with the keyboard, each with the step in positions. */
const CONTEXT_MOVE_DIRECTIONS = {
  /** Earlier in the session transcript: K 2 becomes K 1. */
  up: -1,
  /** Later in the session transcript. */
  down: 1,
} as const satisfies Record<string, 1 | -1>;

/** A direction to move a context item in: a key of `CONTEXT_MOVE_DIRECTIONS`. */
export type ContextMoveDirection = keyof typeof CONTEXT_MOVE_DIRECTIONS;

/**
 * The position a dragged context item lands on.
 *
 * @param draggedIndex Where the item stands among the context items, from 0.
 * @param dropSlotIndex The gap it was dropped into: 0 before the first item, n after the last of n.
 * @returns The new position (1 … n), or `null` when the gap is one of the two beside the item itself.
 */
export function getDroppedContextPosition(draggedIndex: number, dropSlotIndex: number): number | null {
  if (dropSlotIndex === draggedIndex || dropSlotIndex === draggedIndex + 1) return null;
  return dropSlotIndex > draggedIndex ? dropSlotIndex : dropSlotIndex + 1;
}
