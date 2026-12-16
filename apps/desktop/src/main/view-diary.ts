/**
 * The session's diary and context in its view (`view.ts`): the diary entries, numbered by page and place on the page
 * (`DiaryEntryView`), and the context items in the order of the session transcript (`ContextView`, issue #108).
 */
import { getPageSideSortKey, getRegionPageNo, toPlainTimeString, type DiaryEntry, type Id } from "@feldspur/core";
import { getLabelledContextItems, type LabelledContextItem } from "@feldspur/media";
import type { ContextView, DiaryEntryView } from "../shared/api.ts";
import { getPageId, isPdf, isPreviewableImage, type SessionViewBasis } from "./view-basis.ts";

/** A duration in whole or fractional minutes, as the UI edits a lookback. */
export function getDurationInMinutes(durationMs: number): number {
  return Temporal.Duration.from({ milliseconds: durationMs }).total("minutes");
}

/**
 * Where an entry stands in the numbering: by page (main file, then its further images and PDF pages), on a double page
 * first the left, then the right page, then by place on the page from top to bottom.
 */
function getDiaryEntrySortKey(basis: SessionViewBasis, diaryEntry: DiaryEntry): string {
  const firstRegion = diaryEntry.regions[0];
  const source = basis.sourceById.get(firstRegion?.sourceId ?? "");
  const mainSource = source?.partOf ? basis.sourceById.get(source.partOf) : source;
  const pageText = String(firstRegion?.page ?? 0).padStart(4, "0");
  const pageSide = source && firstRegion ? getPageSideSortKey(source, firstRegion) : 0;
  const partLabel = source?.partOf ? source.label : "";
  const yText = (firstRegion?.y ?? 0).toFixed(4);
  const xText = (firstRegion?.x ?? 0).toFixed(4);
  return `${mainSource?.label ?? "~"}:${partLabel}:${pageText}:${pageSide}:${yText}:${xText}`;
}

/** An entry as the view shows it, with its running number. */
function getDiaryEntryView(basis: SessionViewBasis, diaryEntry: DiaryEntry, number: number): DiaryEntryView {
  const { resolvedTimeline } = basis;
  const diaryPlacement = resolvedTimeline.diary.get(diaryEntry.id);
  return {
    role: diaryEntry.role,
    title: diaryEntry.title,
    contextMade: diaryEntry.contextMade,
    refs: diaryEntry.contextRefs,
    contextPosition:
      resolvedTimeline.context.find((contextItem) => contextItem.entryId === diaryEntry.id)?.position ?? null,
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
    lookbackMin: diaryEntry.lookbackMs === null ? null : getDurationInMinutes(diaryEntry.lookbackMs),
    mode: diaryEntry.mode,
    shortText: diaryEntry.shortText,
    fullText: diaryEntry.fullText,
    regions: diaryEntry.regions.map((region) => {
      const source = basis.sourceById.get(region.sourceId);
      return {
        ...region,
        pageNo: source ? getRegionPageNo(source, region) : (region.pageNo ?? null),
        pageNoOwn: region.pageNo != null,
      };
    }),
  };
}

/** The session's diary entries, numbered by page and place on the page (`getDiaryEntrySortKey`). */
export function getDiaryEntryViews(basis: SessionViewBasis): DiaryEntryView[] {
  return basis.input.diaryEntries
    .map((diaryEntry) => ({ diaryEntry, sortKey: getDiaryEntrySortKey(basis, diaryEntry) }))
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
    .map(({ diaryEntry }, entryIndex) => getDiaryEntryView(basis, diaryEntry, entryIndex + 1));
}

/** The picture of a context item: its photo or diary scan, with the frame of its entry if it has one. */
function findContextThumb(basis: SessionViewBasis, labelledItem: LabelledContextItem): ContextView["thumb"] {
  const firstRegion = labelledItem.entry?.regions[0];
  const thumbSource = labelledItem.source ?? (firstRegion ? basis.sourceById.get(firstRegion.sourceId) : undefined);
  if (!thumbSource || (thumbSource.kind !== "photo" && thumbSource.kind !== "diary")) return null;
  return {
    sourceId: thumbSource.id,
    region: firstRegion
      ? {
          page: firstRegion.page,
          x: firstRegion.x,
          y: firstRegion.y,
          width: firstRegion.width,
          height: firstRegion.height,
        }
      : null,
    previewable: isPreviewableImage(thumbSource.fileName),
    isPdf: isPdf(thumbSource.fileName),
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
  const contextItems = getLabelledContextItems(input, basis.resolvedTimeline, basis.personNameById);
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
    thumb: findContextThumb(basis, labelledItem),
  }));
}
