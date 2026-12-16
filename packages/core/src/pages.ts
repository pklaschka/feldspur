/**
 * Page numbering of diary scans. An image (or a PDF page) can show a single page or
 * a double page; the page number in the notebook starts where it is entered. Frames on
 * a double page belong to the left, the right or both pages depending on their position.
 *
 * Part of the diary: the main process sorts and numbers the entries of the view with it
 * (`apps/desktop/src/main/view.ts`), the export writes the labels into source citation and session transcript
 * (`packages/media/src/session-transcript.ts`), and the UI writes the same labels from the values of the view. Only
 * `Source.firstPage`, `Source.pageSpread` and the page number on the frame (`DiaryEntry.regions[].pageNo`) are stored;
 * everything else is computed here. Without Node.
 */

/** What page numbering needs to know about a diary scan (`Source`). */
export interface PagedSource {
  label: string;
  fileName: string;
  /** Page number in the notebook for the (first) image; null = not counted. */
  firstPage: number | null;
  /** An image shows a double page. */
  pageSpread: boolean;
}

/** Frame of a diary entry on a scan, as far as it counts for the page (x and width relative, 0 … 1). */
export interface PageRegion {
  /** PDF page from 0; 0 or omitted for images. */
  page?: number;
  x: number;
  width: number;
  /** Page number entered by hand on the entry; takes precedence over the scan's numbering. */
  pageNo?: number | null;
}

/** Half of a double page a frame lies on; “both” = it reaches clearly across the fold. */
export type PageSide = "left" | "right" | "both";

/** Some leeway beyond the middle: a frame may slightly overlap the fold. */
const FOLD_SLACK = 0.05;

/** Feldspur recognizes PDF scans by the file name: only they can have several pages per scan. */
export function isPdfName(fileName: string): boolean {
  return /\.pdf$/i.test(fileName);
}

/** On which half of a double page does the frame lie? */
export function getPageSide(region: { x: number; width: number }): PageSide {
  if (region.x + region.width <= 0.5 + FOLD_SLACK) return "left";
  if (region.x >= 0.5 - FOLD_SLACK) return "right";
  return "both";
}

/** Pages in the notebook per image or PDF page. */
export function getPagesPerScan(source: Pick<PagedSource, "pageSpread">): number {
  return source.pageSpread ? 2 : 1;
}

/** First and last page number of an image or PDF page (from 0); null = not counted. */
export function scanPages(source: PagedSource, pdfPage = 0): { from: number; to: number } | null {
  if (source.firstPage === null) return null;
  const from = source.firstPage + pdfPage * getPagesPerScan(source);
  return { from, to: from + getPagesPerScan(source) - 1 };
}

/** „S. 3“, „S. 3–4“ */
export function formatPageRange(from: number, to: number): string {
  return from === to ? `S. ${from}` : `S. ${from}–${to}`;
}

/**
 * Label of a place in the diary for source citation and display:
 * “T-01”, “T-03 S. 2” (PDF page), “T-01 links”, “T-01 · S. 7”, “T-01 · S. 7–8”.
 */
export function getDiaryPageLabel(source: PagedSource, region?: PageRegion): string {
  if (region?.pageNo != null) return `${source.label} · S. ${region.pageNo}`;
  const pdfPage = region?.page ?? 0;
  const side = source.pageSpread && region ? getPageSide(region) : "both";
  const pages = scanPages(source, pdfPage);
  if (pages) {
    if (!source.pageSpread || side === "both") return `${source.label} · ${formatPageRange(pages.from, pages.to)}`;
    return `${source.label} · S. ${side === "left" ? pages.from : pages.to}`;
  }
  const pdf = isPdfName(source.fileName) ? ` S. ${pdfPage + 1}` : "";
  const half = source.pageSpread && region && side !== "both" ? (side === "left" ? " links" : " rechts") : "";
  return `${source.label}${pdf}${half}`;
}

/** Order on one image: on double pages first the left page, then the right. */
export function getPageSideSortKey(
  source: Pick<PagedSource, "pageSpread">,
  region: { x: number; width: number },
): number {
  return source.pageSpread && getPageSide(region) === "right" ? 1 : 0;
}

/**
 * Continue numbering across several scans: each following scan begins after the last one of the previous.
 * pdfPages = page count of the PDF (1 for images).
 */
export function getContinuedPages(
  start: { firstPage: number; pageSpread: boolean; pdfPages: number },
  following: { id: string; pdfPages: number }[],
): { id: string; firstPage: number }[] {
  const per = getPagesPerScan(start);
  let next = start.firstPage + start.pdfPages * per;
  return following.map((followingPage) => {
    const firstPage = next;
    next += Math.max(1, followingPage.pdfPages) * per;
    return { id: followingPage.id, firstPage };
  });
}

/** Page number of a frame: entered by hand or from the scan's numbering; null = unknown. */
export function getRegionPageNo(source: PagedSource, region: PageRegion): number | null {
  if (region.pageNo != null) return region.pageNo;
  const pages = scanPages(source, region.page ?? 0);
  if (!pages) return null;
  if (!source.pageSpread) return pages.from;
  const side = getPageSide(region);
  return side === "right" ? pages.to : side === "left" ? pages.from : null;
}

/** Frame with its scan, to compare two frames in reading order (`suggestPageNo`). */
export interface PlacedRegion {
  sourceId: string;
  page?: number;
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
    previous.region.sourceId === current.region.sourceId && (previous.region.page ?? 0) === (current.region.page ?? 0);
  const prevSide = previous.spread ? getPageSide(previous.region) : "both";
  const curSide = current.spread ? getPageSide(current.region) : "both";
  if (sameScan && (prevSide === curSide || curSide === "both" || prevSide === "both")) return previous.pageNo;
  return previous.pageNo + 1;
}
