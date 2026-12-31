/**
 * The session's diary and context in its view (`view.ts`): the diary entries in reading order, numbered and labelled
 * as on the time axis, with margin notes and the question whether an entry goes on (`DiaryEntryView`), and the context
 * items in the order of the session transcript (`ContextView`, issue #108).
 */
import {
  CONTINUATION_EDGE,
  getDiaryEntriesInReadingOrder,
  getDiaryEntryKind,
  getDiaryPageLabelOfFrame,
  toPlainTimeString,
  type DiaryEntry,
  type Id,
} from "@feldspur/core";
import { getLabelledContextItems, type LabelledContextItem } from "@feldspur/media";
import type { ContextView, DiaryEntryContinuation, DiaryEntryView } from "../../shared/api/index.ts";
import {
  getLabelledScanPageOf,
  getMainSourceId,
  isPDF,
  isPreviewableImage,
  type SessionViewBasis,
} from "./view-basis.ts";
// door: the script for the gallery's example data runs this without Electron, which the door would load.
import { getLookbackMinutes } from "../diary/lookback.ts";

/**
 * The session's diary entries in reading order, as the task “Tagebuch” lists them and the export writes them
 * (`getDiaryEntriesInReadingOrder` in the core).
 */
export function getSessionDiaryEntriesInReadingOrder(basis: SessionViewBasis): DiaryEntry[] {
  return getDiaryEntriesInReadingOrder(basis.timelineInput.diaryEntries, {
    sources: basis.timelineInput.sources,
    scanPages: basis.scanPages,
  });
}

/** The session's diary entries in reading order, numbered in that order. */
export function getDiaryEntryViews(basis: SessionViewBasis): DiaryEntryView[] {
  const sortedDiaryEntries = getSessionDiaryEntriesInReadingOrder(basis);
  const marginNoteIdsByDiaryEntryId = new Map<Id, string[]>();
  for (const marginNote of sortedDiaryEntries)
    if (marginNote.marginNoteOfDiaryEntryId !== null)
      marginNoteIdsByDiaryEntryId.set(marginNote.marginNoteOfDiaryEntryId, [
        ...(marginNoteIdsByDiaryEntryId.get(marginNote.marginNoteOfDiaryEntryId) ?? []),
        marginNote.id,
      ]);
  const diaryEntryNumberOnScanById = getDiaryEntryNumbersOnScan(basis, sortedDiaryEntries);
  return sortedDiaryEntries.map((diaryEntry, diaryEntryIndex) =>
    getDiaryEntryView(
      basis,
      diaryEntry,
      {
        diaryEntryNumberInSession: diaryEntryIndex + 1,
        diaryEntryNumberOnScan: diaryEntryNumberOnScanById.get(diaryEntry.id) ?? 0,
      },
      marginNoteIdsByDiaryEntryId.get(diaryEntry.id) ?? [],
    ),
  );
}

/**
 * The context items in the order of the session transcript, each with the dated entries that mention it.
 *
 * @param diaryEntryViews The numbered entries (`getDiaryEntryViews`), for the labels of the mentioning ones.
 */
export function getContextViews(basis: SessionViewBasis, diaryEntryViews: readonly DiaryEntryView[]): ContextView[] {
  const { timelineInput } = basis;
  const labelByDiaryEntryId = new Map<Id, string>(
    diaryEntryViews.map((diaryEntryView) => [diaryEntryView.id, diaryEntryView.label]),
  );
  const contextItems = getLabelledContextItems(
    timelineInput,
    basis.resolvedTimeline,
    basis.personNameById,
    basis.scanPages,
  );
  return contextItems.map((labelledItem) => ({
    key: labelledItem.item.key,
    contextPosition: labelledItem.item.contextPosition,
    diaryEntryId: labelledItem.diaryEntry?.id ?? null,
    sourceId: labelledItem.source?.id ?? null,
    sourceKind: labelledItem.sourceKind,
    title: labelledItem.title,
    personName: labelledItem.person,
    contextMode: labelledItem.contextMode,
    text: labelledItem.text,
    textEditable: !!labelledItem.diaryEntry,
    made: labelledItem.made,
    notedAtPlainTimeString: labelledItem.notedAtPlainTimeString,
    wouldStartPlainDateTimeMs: labelledItem.item.wouldStartPlainDateTimeMs,
    canReturn: !labelledItem.diaryEntry || labelledItem.diaryEntry.frames.length > 0,
    mentionedBy: labelledItem.item.mentionedBy.map((mentioningDiaryEntry) => {
      const diaryEntry = timelineInput.diaryEntries.find(
        (candidate) => candidate.id === mentioningDiaryEntry.diaryEntryId,
      );
      const firstFrame = diaryEntry?.frames[0];
      return {
        diaryEntryId: mentioningDiaryEntry.diaryEntryId,
        diaryEntryLabel: labelByDiaryEntryId.get(mentioningDiaryEntry.diaryEntryId)!,
        notedAtPlainTimeString: toPlainTimeString(mentioningDiaryEntry.notedAtPlainDateTimeMs, {
          smallestUnit: "minute",
        }),
        scanId: firstFrame ? getMainSourceId(basis, firstFrame.sourceId) : null,
      };
    }),
    thumbnail: findContextThumbnail(basis, labelledItem),
  }));
}

/**
 * Which entry of its scan each one is, by the entry's id: 1 for the first in reading order. Context items are not
 * counted; entries without a scan are counted together.
 */
function getDiaryEntryNumbersOnScan(
  basis: SessionViewBasis,
  sortedDiaryEntries: readonly DiaryEntry[],
): Map<Id, number> {
  const countByScanId = new Map<Id | null, number>();
  const diaryEntryNumberOnScanById = new Map<Id, number>();
  for (const diaryEntry of sortedDiaryEntries) {
    if (getDiaryEntryKind(diaryEntry) === "context") continue;
    const scanId = findScanIdOfDiaryEntry(basis, diaryEntry);
    const diaryEntryNumberOnScan = (countByScanId.get(scanId) ?? 0) + 1;
    countByScanId.set(scanId, diaryEntryNumberOnScan);
    diaryEntryNumberOnScanById.set(diaryEntry.id, diaryEntryNumberOnScan);
  }
  return diaryEntryNumberOnScanById;
}

/** The scan an entry begins on (for a further image of a page the scan of that page); `null` without a scan. */
function findScanIdOfDiaryEntry(basis: SessionViewBasis, { frames: [firstFrame] }: DiaryEntry): Id | null {
  return firstFrame ? getMainSourceId(basis, firstFrame.sourceId) : null;
}

/**
 * An entry as the view shows it.
 *
 * @param numbers Its running number in the session, and which entry of its scan it is (`getDiaryEntryNumbersOnScan`).
 * @param marginNoteIds The margin notes belonging to the entry, in reading order.
 */
function getDiaryEntryView(
  basis: SessionViewBasis,
  diaryEntry: DiaryEntry,
  {
    diaryEntryNumberInSession,
    diaryEntryNumberOnScan,
  }: { diaryEntryNumberInSession: number; diaryEntryNumberOnScan: number },
  marginNoteIds: string[],
): DiaryEntryView {
  const { resolvedTimeline } = basis;
  const diaryEntryPlacement = resolvedTimeline.diaryEntryPlacements.get(diaryEntry.id);
  const contextPosition =
    resolvedTimeline.context.find((contextItem) => contextItem.diaryEntryId === diaryEntry.id)?.contextPosition ?? null;
  return {
    role: diaryEntry.role,
    diaryEntryKind: getDiaryEntryKind(diaryEntry),
    marginNoteOfDiaryEntryId: diaryEntry.marginNoteOfDiaryEntryId,
    marginNoteIds,
    isEndConfirmed: diaryEntry.isEndConfirmed,
    isTranscribed: diaryEntry.isTranscribed,
    label: getDiaryEntryLabel(basis, diaryEntry, diaryEntryNumberOnScan, contextPosition),
    continuation: findContinuation(basis, diaryEntry),
    title: diaryEntry.title,
    contextMade: diaryEntry.contextMade,
    refs: diaryEntry.contextRefs,
    contextPosition,
    id: diaryEntry.id,
    diaryEntryNumberInSession,
    notedAtPlainTimeString:
      diaryEntry.notedAtPlainDateTimeMs === null
        ? null
        : toPlainTimeString(diaryEntry.notedAtPlainDateTimeMs, { smallestUnit: "minute" }),
    lookbackRange: diaryEntryPlacement
      ? {
          startPlainDateTimeMs: diaryEntryPlacement.startPlainDateTimeMs,
          endPlainDateTimeMs: diaryEntryPlacement.endPlainDateTimeMs,
        }
      : null,
    lookbackMinutes: diaryEntry.lookbackMs === null ? null : getLookbackMinutes(diaryEntry.lookbackMs),
    diaryEntryMode: diaryEntry.diaryEntryMode,
    shortText: diaryEntry.shortText,
    fullText: diaryEntry.fullText,
    frames: diaryEntry.frames.map((frame) => {
      const scanId = getMainSourceId(basis, frame.sourceId);
      const scanPages = basis.scanPages.filter((scanPage) => scanPage.sourceId === scanId);
      return {
        ...frame,
        diaryPageNumber: frame.diaryPageNumber ?? null,
        diaryPageLabel: getDiaryPageLabelOfFrame(scanPages, frame),
      };
    }),
  };
}

/**
 * The label of an entry as the time axis writes it: “T-02 · 2” (the second entry of the scan T-02), “K 2”, “T · 1”
 * (the first entry without a scan).
 */
function getDiaryEntryLabel(
  basis: SessionViewBasis,
  diaryEntry: DiaryEntry,
  diaryEntryNumberOnScan: number,
  contextPosition: number | null,
): string {
  if (contextPosition !== null) return `K ${contextPosition}`;
  const scan = basis.sourceById.get(findScanIdOfDiaryEntry(basis, diaryEntry) ?? "");
  return `${scan?.label ?? "T"} · ${diaryEntryNumberOnScan}`;
}

/**
 * Whether to ask if the entry goes on: its last frame reaches the bottom edge, there is a next scan page, no frame of
 * the entry lies there yet, and nobody said it ends here.
 */
function findContinuation(basis: SessionViewBasis, diaryEntry: DiaryEntry): DiaryEntryContinuation | null {
  const lastFrame = diaryEntry.frames.at(-1);
  if (!lastFrame || diaryEntry.isEndConfirmed || lastFrame.y + lastFrame.height < CONTINUATION_EDGE) return null;
  const continuation = findNextScanPage(basis, getLabelledScanPageOf(basis, lastFrame));
  if (!continuation) return null;
  const isAlreadyContinued = diaryEntry.frames.some((frame) => {
    const scanPageOfFrame = getLabelledScanPageOf(basis, frame);
    return (
      scanPageOfFrame.sourceId === continuation.nextSourceId &&
      scanPageOfFrame.scanPageIndex === continuation.nextScanPageIndex
    );
  });
  return isAlreadyContinued ? null : continuation;
}

/** The scan page after the given one: the next page of the scan, or the first of the device's next scan. */
function findNextScanPage(
  basis: SessionViewBasis,
  scanPage: { sourceId: Id; scanPageIndex: number },
): DiaryEntryContinuation | null {
  const labelledScanPages = basis.labelledScanPagesBySourceId.get(scanPage.sourceId) ?? [];
  const nextScanPage = labelledScanPages[scanPage.scanPageIndex + 1];
  if (nextScanPage)
    return {
      nextSourceId: scanPage.sourceId,
      nextScanPageIndex: nextScanPage.scanPageIndex,
      nextDiaryPageLabel: nextScanPage.diaryPageLabel,
    };
  const scan = basis.sourceById.get(scanPage.sourceId);
  // The next scan of the device as the list of scans has them (`getDiaryScansInListOrder`: by short label as a number,
  // “T-100” after “T-99”, the order they were collected in); a notebook belongs to one device.
  const scanIdsInListOrder = [...basis.labelledScanPagesBySourceId.keys()];
  const nextScanId = scanIdsInListOrder
    .slice(scanIdsInListOrder.indexOf(scanPage.sourceId) + 1)
    .find((sourceId) => basis.sourceById.get(sourceId)!.deviceId === scan?.deviceId);
  const firstScanPageOfNextScan = nextScanId && basis.labelledScanPagesBySourceId.get(nextScanId)?.[0];
  return firstScanPageOfNextScan
    ? { nextSourceId: nextScanId, nextScanPageIndex: 0, nextDiaryPageLabel: firstScanPageOfNextScan.diaryPageLabel }
    : null;
}

/** The picture of a context item: its photo or diary scan, with the frame of its entry if it has one. */
function findContextThumbnail(basis: SessionViewBasis, labelledItem: LabelledContextItem): ContextView["thumbnail"] {
  const firstFrame = labelledItem.diaryEntry?.frames[0];
  const thumbnailSource = labelledItem.source ?? (firstFrame ? basis.sourceById.get(firstFrame.sourceId) : undefined);
  if (!thumbnailSource || (thumbnailSource.sourceKind !== "photo" && thumbnailSource.sourceKind !== "diary"))
    return null;
  return {
    sourceId: thumbnailSource.id,
    frame: firstFrame
      ? {
          scanPageIndex: firstFrame.scanPageIndex,
          x: firstFrame.x,
          y: firstFrame.y,
          width: firstFrame.width,
          height: firstFrame.height,
        }
      : null,
    previewable: isPreviewableImage(thumbnailSource.fileName),
    isPDF: isPDF(thumbnailSource.fileName),
  };
}
