/**
 * The session's diary and context in its view (`view.ts`): the diary entries in reading order, numbered and labelled
 * as on the time axis, with margin notes and the question whether an entry goes on (`DiaryEntryView`), and the context
 * items in the order of the session transcript (`ContextView`, issue #108).
 */
import {
  CONTINUATION_EDGE,
  getDiaryEntryKind,
  getPageSideSortKey,
  getRegionPageLabel,
  toPlainTimeString,
  type DiaryEntry,
  type Id,
} from "@feldspur/core";
import { getLabelledContextItems, type LabelledContextItem } from "@feldspur/media";
import type { ContextView, DiaryEntryContinuation, DiaryEntryView } from "../shared/api.ts";
import { getCountedScanPageOf, getPageId, isPdf, isPreviewableImage, type SessionViewBasis } from "./view-basis.ts";
import { getLookbackMinutes } from "./lookback.ts";

/**
 * Where an entry stands in reading order: by scan (main file, then its further images), scan page, on a double page
 * first the left, then the right page, then by place on the page from top to bottom. Entries without a scan come last,
 * in the order they were made.
 */
function getDiaryEntrySortKey(basis: SessionViewBasis, diaryEntry: DiaryEntry): string {
  const firstRegion = diaryEntry.regions[0];
  if (!firstRegion) return "~";
  const source = basis.sourceById.get(firstRegion.sourceId);
  const mainSource = source?.partOf ? basis.sourceById.get(source.partOf) : source;
  const pageText = String(firstRegion.page ?? 0).padStart(4, "0");
  const pageSide = getPageSideSortKey(getCountedScanPageOf(basis, firstRegion), firstRegion);
  const partLabel = source?.partOf ? source.label : "";
  const yText = firstRegion.y.toFixed(4);
  const xText = firstRegion.x.toFixed(4);
  // The scan's place in the list of scans (`getDiaryScansInListOrder`), not its short label as text: “T-100” comes
  // after “T-99”.
  const scanPosition = mainSource ? [...basis.countedScanPagesBySourceId.keys()].indexOf(mainSource.id) : -1;
  const scanText = scanPosition === -1 ? "~" : String(scanPosition).padStart(4, "0");
  return `${scanText}:${partLabel}:${pageText}:${pageSide}:${yText}:${xText}`;
}

/** The label of an entry as the time axis writes it: “T-02 · 2”, “K 2”, “T · 3”. */
function getDiaryEntryLabel(
  basis: SessionViewBasis,
  diaryEntry: DiaryEntry,
  number: number,
  contextPosition: number | null,
): string {
  if (contextPosition !== null) return `K ${contextPosition}`;
  const firstRegion = diaryEntry.regions[0];
  const scan = firstRegion && basis.sourceById.get(getPageId(basis, firstRegion.sourceId));
  return `${scan?.label ?? "T"} · ${number}`;
}

/** The scan page after the given one: the next page of the scan, or the first of the device's next scan. */
function findNextScanPage(
  basis: SessionViewBasis,
  scanPage: { sourceId: Id; pageIndex: number },
): DiaryEntryContinuation | null {
  const countedPages = basis.countedScanPagesBySourceId.get(scanPage.sourceId) ?? [];
  const nextPage = countedPages[scanPage.pageIndex + 1];
  if (nextPage)
    return { nextSourceId: scanPage.sourceId, nextPageIndex: nextPage.pageIndex, nextPageLabel: nextPage.pageLabel };
  const scan = basis.sourceById.get(scanPage.sourceId);
  // The next scan of the device as the list of scans has them (`getDiaryScansInListOrder`: by short label as a number,
  // “T-100” after “T-99”, the order they were collected in); a notebook belongs to one device.
  const scanIdsInListOrder = [...basis.countedScanPagesBySourceId.keys()];
  const nextScanId = scanIdsInListOrder
    .slice(scanIdsInListOrder.indexOf(scanPage.sourceId) + 1)
    .find((sourceId) => basis.sourceById.get(sourceId)!.deviceId === scan?.deviceId);
  const nextScanFirstPage = nextScanId && basis.countedScanPagesBySourceId.get(nextScanId)?.[0];
  return nextScanFirstPage
    ? { nextSourceId: nextScanId, nextPageIndex: 0, nextPageLabel: nextScanFirstPage.pageLabel }
    : null;
}

/**
 * Whether to ask if the entry goes on: its last frame reaches the bottom edge, there is a next scan page, no frame of
 * the entry lies there yet, and nobody said it ends here.
 */
function findContinuation(basis: SessionViewBasis, diaryEntry: DiaryEntry): DiaryEntryContinuation | null {
  const lastRegion = diaryEntry.regions.at(-1);
  if (!lastRegion || diaryEntry.isEndConfirmed || lastRegion.y + lastRegion.height < CONTINUATION_EDGE) return null;
  const continuation = findNextScanPage(basis, getCountedScanPageOf(basis, lastRegion));
  if (!continuation) return null;
  const isAlreadyContinued = diaryEntry.regions.some((region) => {
    const regionPage = getCountedScanPageOf(basis, region);
    return regionPage.sourceId === continuation.nextSourceId && regionPage.pageIndex === continuation.nextPageIndex;
  });
  return isAlreadyContinued ? null : continuation;
}

/**
 * An entry as the view shows it, with its running number.
 *
 * @param marginNoteIds The margin notes belonging to the entry, in reading order.
 */
function getDiaryEntryView(
  basis: SessionViewBasis,
  diaryEntry: DiaryEntry,
  number: number,
  marginNoteIds: string[],
): DiaryEntryView {
  const { resolvedTimeline } = basis;
  const diaryPlacement = resolvedTimeline.diary.get(diaryEntry.id);
  const contextPosition =
    resolvedTimeline.context.find((contextItem) => contextItem.entryId === diaryEntry.id)?.position ?? null;
  return {
    role: diaryEntry.role,
    kind: getDiaryEntryKind(diaryEntry),
    marginNoteOfEntryId: diaryEntry.marginNoteOfEntryId,
    marginNoteIds,
    isEndConfirmed: diaryEntry.isEndConfirmed,
    label: getDiaryEntryLabel(basis, diaryEntry, number, contextPosition),
    continuation: findContinuation(basis, diaryEntry),
    title: diaryEntry.title,
    contextMade: diaryEntry.contextMade,
    refs: diaryEntry.contextRefs,
    contextPosition,
    id: diaryEntry.id,
    number,
    notedAtPlainTimeString:
      diaryEntry.notedAtPlainDateTimeMs === null
        ? null
        : toPlainTimeString(diaryEntry.notedAtPlainDateTimeMs, { smallestUnit: "minute" }),
    lookbackRange: diaryPlacement
      ? {
          startPlainDateTimeMs: diaryPlacement.startPlainDateTimeMs,
          endPlainDateTimeMs: diaryPlacement.endPlainDateTimeMs,
        }
      : null,
    lookbackMinutes: diaryEntry.lookbackMs === null ? null : getLookbackMinutes(diaryEntry.lookbackMs),
    mode: diaryEntry.mode,
    shortText: diaryEntry.shortText,
    fullText: diaryEntry.fullText,
    regions: diaryEntry.regions.map((region) => {
      const scanId = getPageId(basis, region.sourceId);
      const scanPages = basis.scanPages.filter((scanPage) => scanPage.sourceId === scanId);
      return { ...region, pageNo: region.pageNo ?? null, pageLabel: getRegionPageLabel(scanPages, region) };
    }),
  };
}

/** The session's diary entries in reading order (`getDiaryEntrySortKey`). */
export function getDiaryEntriesInReadingOrder(basis: SessionViewBasis): DiaryEntry[] {
  return basis.input.diaryEntries
    .map((diaryEntry) => ({ diaryEntry, sortKey: getDiaryEntrySortKey(basis, diaryEntry) }))
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
    .map(({ diaryEntry }) => diaryEntry);
}

/** The session's diary entries in reading order, numbered in that order. */
export function getDiaryEntryViews(basis: SessionViewBasis): DiaryEntryView[] {
  const sortedEntries = getDiaryEntriesInReadingOrder(basis);
  const marginNoteIdsByEntryId = new Map<Id, string[]>();
  for (const marginNote of sortedEntries)
    if (marginNote.marginNoteOfEntryId !== null)
      marginNoteIdsByEntryId.set(marginNote.marginNoteOfEntryId, [
        ...(marginNoteIdsByEntryId.get(marginNote.marginNoteOfEntryId) ?? []),
        marginNote.id,
      ]);
  return sortedEntries.map((diaryEntry, entryIndex) =>
    getDiaryEntryView(basis, diaryEntry, entryIndex + 1, marginNoteIdsByEntryId.get(diaryEntry.id) ?? []),
  );
}

/** The picture of a context item: its photo or diary scan, with the frame of its entry if it has one. */
function findContextThumbnail(basis: SessionViewBasis, labelledItem: LabelledContextItem): ContextView["thumbnail"] {
  const firstRegion = labelledItem.entry?.regions[0];
  const thumbnailSource = labelledItem.source ?? (firstRegion ? basis.sourceById.get(firstRegion.sourceId) : undefined);
  if (!thumbnailSource || (thumbnailSource.kind !== "photo" && thumbnailSource.kind !== "diary")) return null;
  return {
    sourceId: thumbnailSource.id,
    region: firstRegion
      ? {
          page: firstRegion.page,
          x: firstRegion.x,
          y: firstRegion.y,
          width: firstRegion.width,
          height: firstRegion.height,
        }
      : null,
    previewable: isPreviewableImage(thumbnailSource.fileName),
    isPdf: isPdf(thumbnailSource.fileName),
  };
}

/**
 * The context items in the order of the session transcript, each with the dated entries that mention it.
 *
 * @param diaryEntryViews The numbered entries (`getDiaryEntryViews`), for the numbers of the mentioning ones.
 */
export function getContextViews(basis: SessionViewBasis, diaryEntryViews: readonly DiaryEntryView[]): ContextView[] {
  const { input } = basis;
  const numberByEntryId = new Map<Id, number>(
    diaryEntryViews.map((diaryEntryView) => [diaryEntryView.id, diaryEntryView.number]),
  );
  const contextItems = getLabelledContextItems(input, basis.resolvedTimeline, basis.personNameById, basis.scanPages);
  return contextItems.map((labelledItem) => ({
    key: labelledItem.item.key,
    position: labelledItem.item.position,
    entryId: labelledItem.entry?.id ?? null,
    sourceId: labelledItem.source?.id ?? null,
    kind: labelledItem.kind,
    title: labelledItem.title,
    personName: labelledItem.person,
    mode: labelledItem.mode,
    text: labelledItem.text,
    textEditable: !!labelledItem.entry,
    made: labelledItem.made,
    notedAtPlainTimeString: labelledItem.notedAtPlainTimeString,
    wouldStartPlainDateTimeMs: labelledItem.item.wouldStartPlainDateTimeMs,
    canReturn: !labelledItem.entry || labelledItem.entry.regions.length > 0,
    mentionedBy: labelledItem.item.mentionedBy.map((mentioningEntry) => {
      const diaryEntry = input.diaryEntries.find((candidate) => candidate.id === mentioningEntry.entryId);
      const firstRegion = diaryEntry?.regions[0];
      return {
        entryId: mentioningEntry.entryId,
        number: numberByEntryId.get(mentioningEntry.entryId) ?? 0,
        notedAtPlainTimeString: toPlainTimeString(mentioningEntry.notedAtPlainDateTimeMs, { smallestUnit: "minute" }),
        pageId: firstRegion ? getPageId(basis, firstRegion.sourceId) : null,
      };
    }),
    thumbnail: findContextThumbnail(basis, labelledItem),
  }));
}
