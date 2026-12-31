/**
 * What the list on the left of the room “Transkription” shows, computed from the session's view: recordings with the
 * state of their lines, the diary per scan, and the photos. Pure, tested in
 * `apps/desktop/test/rooms/transcription/room-transcription-list-items.test.ts`.
 */
import type { DiaryEntryView, SessionView, SourceView } from "../../../../shared/api.ts";
import { findMainScanIdOfDiaryEntry } from "../../../session/index.ts";
import { isContextDiaryEntry } from "../diary/progress/diaryTranscriptionOrder.ts";
import { getPhotosOfSubject, getPhotoSubjects } from "../photo/photoSubjectOrder.ts";
import { getRecordings } from "../subject/subject.ts";
import type { RecordingListOrder } from "../transcriptionSettings.ts";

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

/** The diary entries of one scan (or the entries without a scan) as a row of the list. */
export interface DiaryListItem {
  /** The scan; `null` for the row “Ohne Scan”. */
  scan: SourceView | null;
  /** How the pages of the scan are called in the diary: the first and the last label; `null` where not counted. */
  firstDiaryPageLabel: string | null;
  lastDiaryPageLabel: string | null;
  /** The entries of the row in reading order: those with a time and margin notes, context items are not counted. */
  diaryEntries: DiaryEntryView[];
  transcribedDiaryEntryCount: number;
}

/** A photo subject as a row of the list. */
export interface PhotoSubjectListItem {
  photoSubject: SourceView;
  /** How many photos the subject has; more than one for a stack. */
  photoCount: number;
}

/**
 * The session's recordings as rows, in the order chosen: by time (the order of “Material” and the time axis) or by
 * their short label.
 */
export function getRecordingListItems(
  sessionView: Pick<SessionView, "sources" | "transcriptLines" | "sourceNotes">,
  recordingListOrder: RecordingListOrder,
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
  for (const sourceNote of sessionView.sourceNotes)
    if (!sourceNote.done)
      openNoteCountBySourceId.set(sourceNote.sourceId, (openNoteCountBySourceId.get(sourceNote.sourceId) ?? 0) + 1);
  let isTranscriptLineWordGiven = false;
  return getRecordingsInOrder(sessionView, recordingListOrder).map((source) => {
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

/** How many recordings have no line yet (“2 noch ohne Zeilen”). */
export function countRecordingsWithoutTranscriptLines(recordingListItems: readonly RecordingListItem[]) {
  return recordingListItems.filter(isWithoutTranscriptLines).length;
}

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

/**
 * The rows under “Tagebuch”: one per scan that is no further image of a page, in the order of the session, and a last
 * one for entries without a scan if there are any. An entry belongs to the scan of its first frame, also
 * when that lies on a further image of the page.
 */
export function getDiaryListItems(
  sessionView: Pick<SessionView, "sources" | "diaryEntries" | "scanPages">,
): DiaryListItem[] {
  // Context items have their own section.
  const countedDiaryEntries = sessionView.diaryEntries.filter((diaryEntry) => !isContextDiaryEntry(diaryEntry));
  const createDiaryListItem = (scan: SourceView | null): DiaryListItem => {
    const diaryEntries = countedDiaryEntries.filter(
      (diaryEntry) => findMainScanIdOfDiaryEntry(sessionView.sources, diaryEntry) === (scan?.id ?? null),
    );
    const scanPages = sessionView.scanPages.filter((scanPage) => scanPage.sourceId === scan?.id);
    // A double page is labelled “2–3”: the row names the first and the last single page.
    const diaryPageLabels = scanPages.flatMap((scanPage) => scanPage.diaryPageLabel?.split(/\s*[-–—]\s*/) ?? []);
    return {
      scan,
      firstDiaryPageLabel: diaryPageLabels[0] ?? null,
      lastDiaryPageLabel: diaryPageLabels.at(-1) ?? null,
      diaryEntries,
      transcribedDiaryEntryCount: diaryEntries.filter((diaryEntry) => diaryEntry.isTranscribed).length,
    };
  };
  const scanItems = sessionView.sources
    .filter((source) => source.sourceKind === "diary" && !source.mainImageId)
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

/** The photo subjects as rows, by time, those without a time last (`getPhotoSubjects`). */
export function getPhotoSubjectListItems(
  sessionView: Pick<SessionView, "sources" | "context">,
): PhotoSubjectListItem[] {
  return getPhotoSubjects(sessionView).map((photoSubject) => ({
    photoSubject,
    photoCount: getPhotosOfSubject(sessionView, photoSubject).length,
  }));
}

/**
 * The session's recordings in the order chosen. By label, numbers count by their value (“V-2” before “V-10”), whatever
 * the UI language.
 */
function getRecordingsInOrder(
  sessionView: Pick<SessionView, "sources">,
  recordingListOrder: RecordingListOrder,
): SourceView[] {
  const recordings = getRecordings(sessionView);
  if (recordingListOrder === "byTime") return recordings;
  const labelCollator = new Intl.Collator(undefined, { numeric: true });
  return recordings.toSorted((a, b) => labelCollator.compare(a.label, b.label));
}

/**
 * Whether a recording still waits for its first line: it has none and its original is there. A recording whose
 * original is missing says “Original fehlt” instead and is not counted, as in the design.
 */
function isWithoutTranscriptLines(recordingListItem: RecordingListItem) {
  return recordingListItem.transcriptLineCount === 0 && !recordingListItem.isOriginalMissing;
}
