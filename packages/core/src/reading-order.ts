/**
 * Reading order of the diary (= „Lesereihenfolge“): the order in which the scans, their pages and the entries on them
 * are read, as the task “Tagebuch” lists them. One place for all who order by it: the main process numbers the
 * entries of the view and finds the entry a margin note belongs to (`apps/desktop/src/main/view/view-diary.ts`), the
 * export lists margin notes and entries with the same noted-at time in it (`packages/media/src/session-transcript/session-transcript.ts`),
 * and the context items without an order of their own follow it (`getContextItems` in `resolve.ts`). Without Node.
 */
import type { DiaryEntry, Source } from "./model.ts";
import { getScanSpreadSideSortKey, getLabelledScanPage, type ScanPageLabelInput } from "./diary-page-labels.ts";

/** What the reading order needs to know about an entry: its frames, the first one deciding its place. */
type ReadingOrderDiaryEntry = Pick<DiaryEntry, "frames">;

/** What the reading order needs to know about the session: its sources and what is entered for its scan pages. */
interface ReadingOrderBasis {
  sources: readonly Pick<Source, "id" | "sourceKind" | "mainImageId" | "label">[];
  /** What is entered for scan pages (`ScanPage`), of the whole session; decides which pages are double pages. */
  scanPages: readonly (ScanPageLabelInput & { sourceId: string })[];
}

/** Where an entry's first frame lies, as the values compared one after the other. */
interface ReadingPlace {
  /** Place of the scan in the list of scans (`getDiaryScansInListOrder`); `Infinity` if the scan is not listed. */
  scanPosition: number;
  /** Short label of the further image of a page the frame lies on; empty on the main file. */
  furtherImageLabel: string;
  scanPageIndex: number;
  /** 0 for the left page or a single page, 1 for the right page of a double page. */
  scanSpreadSideSortKey: number;
  y: number;
  x: number;
}

/** What `findReadingPlace` looks up, built once per sorting. */
interface ReadingOrderLookup {
  sourceById: ReadonlyMap<string, ReadingOrderBasis["sources"][number]>;
  /** Place of each diary scan in the list of scans. */
  scanPositionById: ReadonlyMap<string, number>;
}

/**
 * Compares short labels (“T-01”, “F-12”) by their number where they have one: “T-99” before “T-100”, not after it as
 * text would.
 */
const SHORT_LABEL_COLLATOR = new Intl.Collator("en", { numeric: true });

/**
 * The diary entries in reading order: by scan as the list of scans has them (main file, then its further images), scan
 * page, on a double page first the left, then the right page, then by place of the first frame on the page from top
 * to bottom. Entries without a scan come last, in the order given.
 *
 * Computes each entry's place once (filtering the session's scan pages per entry, which is linear in their number:
 * a few hundred pages per session; beyond that, group them by scan first), then sorts.
 *
 * @param diaryEntries The entries to order, in the order they were made (decides among entries without a scan).
 */
export function getDiaryEntriesInReadingOrder<T extends ReadingOrderDiaryEntry>(
  diaryEntries: readonly T[],
  basis: ReadingOrderBasis,
): T[] {
  const lookup: ReadingOrderLookup = {
    sourceById: new Map(basis.sources.map((source) => [source.id, source])),
    scanPositionById: new Map(getDiaryScansInListOrder(basis.sources).map((scan, index) => [scan.id, index])),
  };
  return diaryEntries
    .map((diaryEntry) => ({ diaryEntry, place: findReadingPlace(basis, lookup, diaryEntry) }))
    .toSorted((a, b) => {
      if (!a.place || !b.place) return (a.place ? 0 : 1) - (b.place ? 0 : 1);
      return compareReadingPlaces(a.place, b.place);
    })
    .map(({ diaryEntry }) => diaryEntry);
}

/** Compares two short labels for sorting, counting their numbers as numbers (“T-99” before “T-100”). */
export function compareShortLabels(a: string, b: string): number {
  return SHORT_LABEL_COLLATOR.compare(a, b);
}

/**
 * The diary scans of a session (main files, not further images of a page) in the order the task “Tagebuch” lists
 * them, which is the order of collecting: by short label, counting its number as a number.
 *
 * @param sources The session's sources, in any order.
 */
export function getDiaryScansInListOrder<T extends Pick<Source, "sourceKind" | "mainImageId" | "label">>(
  sources: readonly T[],
): T[] {
  return sources
    .filter((source) => source.sourceKind === "diary" && !source.mainImageId)
    .toSorted((a, b) => compareShortLabels(a.label, b.label));
}

/** The place of an entry's first frame in reading order; null for an entry without a scan. */
function findReadingPlace(
  basis: ReadingOrderBasis,
  lookup: ReadingOrderLookup,
  diaryEntry: ReadingOrderDiaryEntry,
): ReadingPlace | null {
  const firstFrame = diaryEntry.frames[0];
  if (!firstFrame) return null;
  const source = lookup.sourceById.get(firstFrame.sourceId);
  const mainImageId = source?.mainImageId ?? firstFrame.sourceId;
  const scanPageIndex = firstFrame.scanPageIndex ?? 0;
  const scanPage = getLabelledScanPage(
    basis.scanPages.filter((candidate) => candidate.sourceId === mainImageId),
    scanPageIndex,
  );
  return {
    scanPosition: lookup.scanPositionById.get(mainImageId) ?? Infinity,
    furtherImageLabel: source?.mainImageId ? source.label : "",
    scanPageIndex,
    scanSpreadSideSortKey: getScanSpreadSideSortKey(scanPage, firstFrame),
    y: firstFrame.y,
    x: firstFrame.x,
  };
}

/**
 * Compares two places in reading order: scan, further image, scan page, page of a double page, top to bottom, left to
 * right.
 */
function compareReadingPlaces(a: ReadingPlace, b: ReadingPlace): number {
  return (
    a.scanPosition - b.scanPosition ||
    compareShortLabels(a.furtherImageLabel, b.furtherImageLabel) ||
    a.scanPageIndex - b.scanPageIndex ||
    a.scanSpreadSideSortKey - b.scanSpreadSideSortKey ||
    a.y - b.y ||
    a.x - b.x
  );
}
