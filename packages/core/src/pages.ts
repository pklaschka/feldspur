/**
 * Page numbering of diary scans. A scan (`Source` of kind “diary”) is an image or a PDF; each image or PDF page is a
 * scan page (= „Scanseite“, `ScanPage`) and shows a single page or a double page of the notebook. A scan page is called
 * by its label (= „Seite im Tagebuch“: “4”, “6–7”, “A1”); entered on one page, it counts on over the following pages
 * until another label is entered (`getScanPageLabels`). Frames on a double page belong to the left, the right or both
 * pages depending on their position.
 *
 * Part of the diary: the main process sorts and numbers the entries of the view with it
 * (`apps/desktop/src/main/view-diary.ts`), the export writes the labels into source citation and session transcript
 * (`packages/media/src/session-transcript.ts`, `packages/media/src/context.ts`). Only what is entered per scan page
 * (`ScanPage`) and the page number on the frame (`DiaryEntry.regions[].pageNo`) are stored; everything else is computed
 * here. Without Node.
 */
import type { ScanPage } from "./model.ts";

/** What page numbering reads from what is entered for a scan page. */
export type ScanPageNumbering = Pick<ScanPage, "scanPageIndex" | "ownPageLabel" | "isSpread">;

/** A scan page with the label it is called by, entered or counted on. */
export interface CountedScanPage {
  scanPageIndex: number;
  /** “4”, “8–9”, “A2”; null = not counted (nothing entered before, or a label without a number ended the count). */
  pageLabel: string | null;
  /** The scan page shows a double page, entered or as the page before. */
  isSpread: boolean;
}

/** What labelling a place in the diary needs to know about a scan: its short label, file name and scan pages. */
export interface PagedScan {
  label: string;
  fileName: string;
  /** What is entered for the scan's pages (only its own; any order). */
  scanPages: readonly ScanPageNumbering[];
}

/**
 * A scan with what is entered for its pages, for `getDiaryPageLabel`.
 *
 * @param scanPages What is entered for scan pages; may hold those of other scans too (e.g. of the whole session).
 */
export function getPagedScan(
  source: { id: string; label: string; fileName: string },
  scanPages: readonly ScanPage[],
): PagedScan {
  return {
    label: source.label,
    fileName: source.fileName,
    scanPages: scanPages.filter((scanPage) => scanPage.sourceId === source.id),
  };
}

/** Frame of a diary entry on a scan, as far as it counts for the page (x and width relative, 0 … 1). */
export interface PageRegion {
  /** Scan page: the PDF page from 0; 0 or omitted for images. */
  scanPageIndex?: number;
  x: number;
  width: number;
  /** Page number entered by hand on the entry; takes precedence over the scan's numbering. */
  pageNo?: number | null;
}

/**
 * How far down a scan page (0 = top, 1 = bottom) the bottom edge of an entry's last frame must reach for it to count
 * as reaching the edge: then the entry probably goes on on the next scan page (= „Fortsetzung“).
 */
export const CONTINUATION_EDGE = 0.97;

/** Half of a double page a frame lies on; “both” = it reaches clearly across the fold. */
export type PageSide = "left" | "right" | "both";

/** Some leeway beyond the middle: a frame may slightly overlap the fold. */
const FOLD_SLACK = 0.05;

/**
 * A label that can be counted on: anything before a number at the end (“A” in “A1”, empty in “4”), and for a range
 * (“6–7”, “A1–A2”) both numbers. A dash, en dash or em dash separates a range.
 */
const COUNTABLE_LABEL_PATTERN = /^(.*?)(\d+)(?:\s*[-–—]\s*(.*?)(\d+))?$/;

/** The parts of a label that can be counted on; null for a label without a number at the end (“Umschlag”, “12a”). */
interface CountableLabel {
  prefix: string;
  firstNumber: number;
  /** The second number of a range; null for a single page. */
  lastNumber: number | null;
  /** What stands before the second number of a range (“A” in “A1–A2”); empty if nothing. */
  lastPrefix: string;
}

function parseCountableLabel(pageLabel: string): CountableLabel | null {
  const match = COUNTABLE_LABEL_PATTERN.exec(pageLabel.trim());
  if (!match) return null;
  return {
    prefix: match[1]!,
    firstNumber: Number(match[2]),
    lastNumber: match[4] === undefined ? null : Number(match[4]),
    lastPrefix: match[3] ?? "",
  };
}

/**
 * How many pages of the notebook a label names: a range (“6–7”) two, a single number (“4”) one.
 *
 * @returns 1 or 2; null for a label that names no count (“Umschlag”), where the caller decides, e.g. like the page before.
 */
export function countPagesInLabel(pageLabel: string): 1 | 2 | null {
  const countableLabel = parseCountableLabel(pageLabel);
  if (!countableLabel) return null;
  return countableLabel.lastNumber === null ? 1 : 2;
}

/** Where counting goes on: what stands before the number and the next number; null = counting stopped. */
type NextPage = { prefix: string; number: number } | null;

/** The label of a counted scan page: one number, or two for a double page (the prefix before both). */
function formatCountedLabel(nextPage: NonNullable<NextPage>, isSpread: boolean): string {
  const { prefix, number } = nextPage;
  return isSpread ? `${prefix}${number}–${prefix}${number + 1}` : `${prefix}${number}`;
}

/** Where counting goes on after an entered label. */
function getNextPageAfter(pageLabel: string): NextPage {
  const countableLabel = parseCountableLabel(pageLabel);
  if (!countableLabel) return null;
  return { prefix: countableLabel.prefix, number: (countableLabel.lastNumber ?? countableLabel.firstNumber) + 1 };
}

/**
 * The labels of a scan's pages: an entered label applies, the pages after it count on (after “4” comes “5”, after
 * “6–7” comes “8–9”, after “A1” comes “A2”), until another label is entered. A label without a number at the end ends
 * the count: the pages after it stay without one. Whether a page is a double page is entered or like the page before;
 * the first page without an entry is a single page. A page with a label but no entry about double pages is one if its
 * label names two pages (`countPagesInLabel`).
 *
 * @param scanPages What is entered for the scan's pages (any order; pages without a row count as entered nothing).
 * @param scanPageCount Number of scan pages (1 for an image, the page count for a PDF).
 * @returns One entry per scan page, in page order.
 */
export function getScanPageLabels(scanPages: readonly ScanPageNumbering[], scanPageCount: number): CountedScanPage[] {
  const scanPageByIndex = new Map(scanPages.map((scanPage) => [scanPage.scanPageIndex, scanPage]));
  const countedPages: CountedScanPage[] = [];
  let nextPage: NextPage = null;
  let isSpread = false;
  for (let scanPageIndex = 0; scanPageIndex < scanPageCount; scanPageIndex++) {
    const scanPage = scanPageByIndex.get(scanPageIndex);
    const ownPageLabel = scanPage?.ownPageLabel ?? null;
    const pageCountInLabel = ownPageLabel === null ? null : countPagesInLabel(ownPageLabel);
    isSpread = scanPage?.isSpread ?? (pageCountInLabel === null ? isSpread : pageCountInLabel === 2);
    if (ownPageLabel !== null) {
      countedPages.push({ scanPageIndex, pageLabel: ownPageLabel, isSpread });
      nextPage = getNextPageAfter(ownPageLabel);
      continue;
    }
    countedPages.push({ scanPageIndex, pageLabel: nextPage && formatCountedLabel(nextPage, isSpread), isSpread });
    if (nextPage) nextPage = { prefix: nextPage.prefix, number: nextPage.number + (isSpread ? 2 : 1) };
  }
  return countedPages;
}

/** The label of one scan page, counted on from the pages before it (`getScanPageLabels`). */
export function getScanPageLabel(scanPages: readonly ScanPageNumbering[], scanPageIndex: number): CountedScanPage {
  return getScanPageLabels(scanPages, scanPageIndex + 1)[scanPageIndex]!;
}

/**
 * Continue numbering across several scans (= „In den folgenden Scans weiterzählen“): each following scan begins its
 * first page where the scan before it ends, as if all were one notebook.
 *
 * @param start The scan to count on from, with its page count.
 * @param following The scans after it, in order, each with its page count.
 * @returns Per following scan the label and double page its first page gets; a null label where the count has stopped.
 */
export function getContinuedPageLabels(
  start: { scanPages: readonly ScanPageNumbering[]; scanPageCount: number },
  following: readonly { id: string; scanPages: readonly ScanPageNumbering[]; scanPageCount: number }[],
): { id: string; ownPageLabel: string | null; isSpread: boolean }[] {
  const joinedScanPages: ScanPageNumbering[] = [...start.scanPages];
  const firstPageIndexById = new Map<string, number>();
  // A scan has a page at least (a PDF that could not be counted counts as one), as for the following scans.
  let pageOffset = Math.max(1, start.scanPageCount);
  for (const scan of following) {
    firstPageIndexById.set(scan.id, pageOffset);
    for (const scanPage of scan.scanPages)
      joinedScanPages.push({
        scanPageIndex: pageOffset + scanPage.scanPageIndex,
        // The first page counts on; labels entered further in stay.
        ownPageLabel: scanPage.scanPageIndex === 0 ? null : scanPage.ownPageLabel,
        isSpread: scanPage.isSpread,
      });
    pageOffset += Math.max(1, scan.scanPageCount);
  }
  const countedPages = getScanPageLabels(joinedScanPages, pageOffset);
  return following.map((scan) => {
    const firstPage = countedPages[firstPageIndexById.get(scan.id)!]!;
    return { id: scan.id, ownPageLabel: firstPage.pageLabel, isSpread: firstPage.isSpread };
  });
}

/** Feldspur recognizes PDF scans by the file name: only they can have several pages per scan. */
export function isPDFName(fileName: string): boolean {
  return /\.pdf$/i.test(fileName);
}

/** On which half of a double page does the frame lie? */
export function getPageSide(region: { x: number; width: number }): PageSide {
  if (region.x + region.width <= 0.5 + FOLD_SLACK) return "left";
  if (region.x >= 0.5 - FOLD_SLACK) return "right";
  return "both";
}

/** The label of one half of a double page: “6” and “7” of “6–7”; a label that names no range stays whole. */
function getHalfPageLabel(pageLabel: string, side: Exclude<PageSide, "both">): string {
  const countableLabel = parseCountableLabel(pageLabel);
  if (countableLabel?.lastNumber == null) return pageLabel;
  if (side === "left") return `${countableLabel.prefix}${countableLabel.firstNumber}`;
  return `${countableLabel.lastPrefix || countableLabel.prefix}${countableLabel.lastNumber}`;
}

/**
 * The label of the page a frame lies on: entered by hand on the frame, otherwise the scan page's label, on a double
 * page the half the frame lies on.
 *
 * @returns null if the scan page is not counted and the frame has no page number of its own.
 */
export function getRegionPageLabel(scanPages: readonly ScanPageNumbering[], region: PageRegion): string | null {
  if (region.pageNo != null) return String(region.pageNo);
  const countedPage = getScanPageLabel(scanPages, region.scanPageIndex ?? 0);
  if (countedPage.pageLabel === null) return null;
  const side = countedPage.isSpread ? getPageSide(region) : "both";
  return side === "both" ? countedPage.pageLabel : getHalfPageLabel(countedPage.pageLabel, side);
}

/**
 * Label of a place in the diary for source citation and display:
 * “T-01”, “T-03 S. 2” (PDF page without numbering), “T-01 links”, “T-01 · S. 7”, “T-01 · S. 7–8”, “T-01 · S. A2”.
 */
export function getDiaryPageLabel(scan: PagedScan, region?: PageRegion): string {
  if (region?.pageNo != null) return `${scan.label} · S. ${region.pageNo}`;
  const scanPageIndex = region?.scanPageIndex ?? 0;
  const countedPage = getScanPageLabel(scan.scanPages, scanPageIndex);
  const side = countedPage.isSpread && region ? getPageSide(region) : "both";
  if (countedPage.pageLabel !== null)
    return `${scan.label} · S. ${side === "both" ? countedPage.pageLabel : getHalfPageLabel(countedPage.pageLabel, side)}`;
  const pdfPage = isPDFName(scan.fileName) ? ` S. ${scanPageIndex + 1}` : "";
  const half = side === "both" ? "" : side === "left" ? " links" : " rechts";
  return `${scan.label}${pdfPage}${half}`;
}

/** Order on one scan page: on double pages first the left page, then the right. */
export function getPageSideSortKey(scanPage: { isSpread: boolean }, region: { x: number; width: number }): number {
  return scanPage.isSpread && getPageSide(region) === "right" ? 1 : 0;
}

/** Frame with its scan, to compare two frames in reading order (`suggestPageNo`). */
export interface PlacedRegion {
  sourceId: string;
  scanPageIndex?: number;
  x: number;
  width: number;
}

/**
 * Suggestion for a frame's page number from the previous entry (reading order):
 * same page → same number, otherwise the next. On double pages the half counts too.
 */
export function suggestPageNo(
  previous: { region: PlacedRegion; pageNo: number; spread: boolean } | null,
  current: { region: PlacedRegion; spread: boolean },
): number | null {
  if (!previous) return null;
  const sameScan =
    previous.region.sourceId === current.region.sourceId &&
    (previous.region.scanPageIndex ?? 0) === (current.region.scanPageIndex ?? 0);
  const previousSide = previous.spread ? getPageSide(previous.region) : "both";
  const currentSide = current.spread ? getPageSide(current.region) : "both";
  if (sameScan && (previousSide === currentSide || currentSide === "both" || previousSide === "both"))
    return previous.pageNo;
  return previous.pageNo + 1;
}
