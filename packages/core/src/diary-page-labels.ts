/**
 * Page numbering of diary scans. A scan (`Source` of kind “diary”) is an image or a PDF; each image or PDF page is a
 * scan page (= „Scanseite“, `ScanPage`) and shows a single page or a double page of the notebook. A scan page is called
 * by its label (= „Seite im Tagebuch“: “4”, “6–7”, “A1”); entered on one page, it counts on over the following pages
 * until another label is entered (`getLabelledScanPages`). Frames on a double page belong to the left, the right or
 * both pages depending on their position.
 *
 * Part of the diary: the main process sorts and numbers the entries of the view with it
 * (`apps/desktop/src/main/view/view-diary.ts`), the export writes the labels into source citation and session transcript
 * (`packages/media/src/session-transcript/session-transcript.ts`, `packages/media/src/session-transcript/context.ts`). Only what is entered per scan page
 * (`ScanPage`) and the page number on the frame (`DiaryEntry.frames[].diaryPageNumber`) are stored; everything else is
 * computed here. Without Node.
 */
import type { DiaryEntry, Id, ScanPage, Source } from "./model.ts";

/** What page numbering reads from what is entered for a scan page. */
export type ScanPageLabelInput = Pick<ScanPage, "scanPageIndex" | "ownDiaryPageLabel" | "isScanSpread">;

/** A scan page with the label it is called by, entered or counted on. */
export interface LabelledScanPage {
  scanPageIndex: number;
  /** “4”, “8–9”, “A2”; null = not counted (nothing entered before, or a label without a number ended the count). */
  diaryPageLabel: string | null;
  /** The scan page shows a double page, entered or as the page before. */
  isScanSpread: boolean;
}

/** What labelling a place in the diary needs to know about a scan: its short label, file name and scan pages. */
export interface LabelledScan {
  label: string;
  fileName: string;
  /** What is entered for the scan's pages (only its own; any order). */
  scanPages: readonly ScanPageLabelInput[];
}

/** Half of a double page a frame lies on; “both” = it reaches clearly across the fold. */
export type ScanSpreadSide = "left" | "right" | "both";

/** The parts of a label that can be counted on; null for a label without a number at the end (“Umschlag”, “12a”). */
interface CountableLabel {
  prefix: string;
  firstNumber: number;
  /** The second number of a range; null for a single page. */
  lastNumber: number | null;
  /** What stands before the second number of a range (“A” in “A1–A2”); empty if nothing. */
  lastPrefix: string;
}

/** Where counting goes on: what stands before the number and the next number; null = counting stopped. */
type NextDiaryPage = { prefix: string; diaryPageNumber: number } | null;

/**
 * How far down a scan page (0 = top, 1 = bottom) the bottom edge of an entry's last frame must reach for it to count
 * as reaching the edge: then the entry probably goes on on the next scan page (= „Fortsetzung“).
 */
export const CONTINUATION_EDGE = 0.97;

/** Some leeway beyond the middle: a frame may slightly overlap the fold. */
const FOLD_SLACK = 0.05;

/**
 * A label that can be counted on: anything before a number at the end (“A” in “A1”, empty in “4”), and for a range
 * (“6–7”, “A1–A2”) both numbers. A dash, en dash or em dash separates a range.
 */
const COUNTABLE_LABEL_PATTERN = /^(.*?)(\d+)(?:\s*[-–—]\s*(.*?)(\d+))?$/;

/**
 * A scan with what is entered for its pages, for `getScanAndDiaryPageLabel`.
 *
 * @param scanPages What is entered for scan pages; may hold those of other scans too (e.g. of the whole session).
 */
export function getLabelledScan(
  source: { id: string; label: string; fileName: string },
  scanPages: readonly ScanPage[],
): LabelledScan {
  return {
    label: source.label,
    fileName: source.fileName,
    scanPages: scanPages.filter((scanPage) => scanPage.sourceId === source.id),
  };
}

/**
 * How many pages of the notebook a label names: a range (“6–7”) two, a single number (“4”) one.
 *
 * @returns 1 or 2; null for a label that names no count (“Umschlag”), where the caller decides, e.g. like the page
 *   before.
 */
export function countDiaryPagesInLabel(diaryPageLabel: string): 1 | 2 | null {
  const countableLabel = parseCountableLabel(diaryPageLabel);
  if (!countableLabel) return null;
  return countableLabel.lastNumber === null ? 1 : 2;
}

/**
 * The labels of a scan's pages: an entered label applies, the pages after it count on (after “4” comes “5”, after
 * “6–7” comes “8–9”, after “A1” comes “A2”), until another label is entered. A label without a number at the end ends
 * the count: the pages after it stay without one. Whether a page is a double page is entered or like the page before;
 * the first page without an entry is a single page. A page with a label but no entry about double pages is one if its
 * label names two pages (`countDiaryPagesInLabel`).
 *
 * @param scanPages What is entered for the scan's pages (any order; pages without a row count as entered nothing).
 * @param scanPageCount Number of scan pages (1 for an image, the page count for a PDF).
 * @returns One entry per scan page, in page order.
 */
export function getLabelledScanPages(
  scanPages: readonly ScanPageLabelInput[],
  scanPageCount: number,
): LabelledScanPage[] {
  const scanPageByIndex = new Map(scanPages.map((scanPage) => [scanPage.scanPageIndex, scanPage]));
  const labelledScanPages: LabelledScanPage[] = [];
  let nextDiaryPage: NextDiaryPage = null;
  let isScanSpread = false;
  for (let scanPageIndex = 0; scanPageIndex < scanPageCount; scanPageIndex++) {
    const scanPage = scanPageByIndex.get(scanPageIndex);
    const ownDiaryPageLabel = scanPage?.ownDiaryPageLabel ?? null;
    const diaryPageCountInLabel = ownDiaryPageLabel === null ? null : countDiaryPagesInLabel(ownDiaryPageLabel);
    isScanSpread =
      scanPage?.isScanSpread ?? (diaryPageCountInLabel === null ? isScanSpread : diaryPageCountInLabel === 2);
    if (ownDiaryPageLabel !== null) {
      labelledScanPages.push({ scanPageIndex, diaryPageLabel: ownDiaryPageLabel, isScanSpread });
      nextDiaryPage = getNextDiaryPageAfter(ownDiaryPageLabel);
      continue;
    }
    labelledScanPages.push({
      scanPageIndex,
      diaryPageLabel: nextDiaryPage && formatCountedLabel(nextDiaryPage, isScanSpread),
      isScanSpread,
    });
    if (nextDiaryPage)
      nextDiaryPage = {
        prefix: nextDiaryPage.prefix,
        diaryPageNumber: nextDiaryPage.diaryPageNumber + (isScanSpread ? 2 : 1),
      };
  }
  return labelledScanPages;
}

/** The label of one scan page, counted on from the pages before it (`getLabelledScanPages`). */
export function getLabelledScanPage(scanPages: readonly ScanPageLabelInput[], scanPageIndex: number): LabelledScanPage {
  return getLabelledScanPages(scanPages, scanPageIndex + 1)[scanPageIndex]!;
}

/**
 * Continue numbering across several scans (= „In den folgenden Scans weiterzählen“): each following scan begins its
 * first page where the scan before it ends, as if all were one notebook.
 *
 * @param start The scan to count on from, with its page count.
 * @param following The scans after it, in order, each with its page count.
 * @returns Per following scan the label and double page its first page gets; a null label where the count has stopped.
 */
export function getFirstDiaryPageLabelsOfFollowingScans(
  start: { scanPages: readonly ScanPageLabelInput[]; scanPageCount: number },
  following: readonly { id: string; scanPages: readonly ScanPageLabelInput[]; scanPageCount: number }[],
): { id: string; ownDiaryPageLabel: string | null; isScanSpread: boolean }[] {
  const joinedScanPages: ScanPageLabelInput[] = [...start.scanPages];
  const firstScanPageIndexById = new Map<string, number>();
  // A scan has a page at least (a PDF that could not be counted counts as one), as for the following scans.
  let scanPageOffset = Math.max(1, start.scanPageCount);
  for (const scan of following) {
    firstScanPageIndexById.set(scan.id, scanPageOffset);
    for (const scanPage of scan.scanPages)
      joinedScanPages.push({
        scanPageIndex: scanPageOffset + scanPage.scanPageIndex,
        // The first page counts on; labels entered further in stay.
        ownDiaryPageLabel: scanPage.scanPageIndex === 0 ? null : scanPage.ownDiaryPageLabel,
        isScanSpread: scanPage.isScanSpread,
      });
    scanPageOffset += Math.max(1, scan.scanPageCount);
  }
  const labelledScanPages = getLabelledScanPages(joinedScanPages, scanPageOffset);
  return following.map((scan) => {
    const firstScanPage = labelledScanPages[firstScanPageIndexById.get(scan.id)!]!;
    return { id: scan.id, ownDiaryPageLabel: firstScanPage.diaryPageLabel, isScanSpread: firstScanPage.isScanSpread };
  });
}

/** Feldspur recognizes PDF scans by the file name: only they can have several pages per scan. */
export function isPDFName(fileName: string): boolean {
  return /\.pdf$/i.test(fileName);
}

/**
 * How many scan pages a scan has: 1 for an image, the page count read from a PDF, at least 1 (a PDF read as having no
 * page still shows as one scan page, saying in its place that it cannot be shown; it would vanish from the list else).
 *
 * @param scanPageCounts The session's known PDF page counts (`ProjectStore.getScanPageCounts`).
 * @returns null for a PDF whose pages are not counted yet.
 */
export function getScanPageCount(
  source: Pick<Source, "id" | "fileName">,
  scanPageCounts: ReadonlyMap<Id, number>,
): number | null {
  if (!isPDFName(source.fileName)) return 1;
  const scanPageCount = scanPageCounts.get(source.id);
  return scanPageCount === undefined ? null : Math.max(1, scanPageCount);
}

/** On which half of a double page does the frame lie? */
export function getScanSpreadSide(frame: { x: number; width: number }): ScanSpreadSide {
  if (frame.x + frame.width <= 0.5 + FOLD_SLACK) return "left";
  if (frame.x >= 0.5 - FOLD_SLACK) return "right";
  return "both";
}

/**
 * The label of the page a frame lies on: entered by hand on the frame, otherwise the scan page's label, on a double
 * page the half the frame lies on.
 *
 * @returns null if the scan page is not counted and the frame has no page number of its own.
 */
export function getDiaryPageLabelOfFrame(
  scanPages: readonly ScanPageLabelInput[],
  frame: Pick<DiaryEntry["frames"][number], "scanPageIndex" | "x" | "width" | "diaryPageNumber">,
): string | null {
  if (frame.diaryPageNumber != null) return String(frame.diaryPageNumber);
  const labelledScanPage = getLabelledScanPage(scanPages, frame.scanPageIndex ?? 0);
  if (labelledScanPage.diaryPageLabel === null) return null;
  const side = labelledScanPage.isScanSpread ? getScanSpreadSide(frame) : "both";
  return side === "both"
    ? labelledScanPage.diaryPageLabel
    : getDiaryPageLabelOfScanSpreadSide(labelledScanPage.diaryPageLabel, side);
}

/**
 * Label of a place in the diary for source citation and display:
 * “T-01”, “T-03 S. 2” (PDF page without numbering), “T-01 links”, “T-01 · S. 7”, “T-01 · S. 7–8”, “T-01 · S. A2”.
 */
export function getScanAndDiaryPageLabel(
  scan: LabelledScan,
  frame?: Pick<DiaryEntry["frames"][number], "scanPageIndex" | "x" | "width" | "diaryPageNumber">,
): string {
  if (frame?.diaryPageNumber != null) return `${scan.label} · S. ${frame.diaryPageNumber}`;
  const scanPageIndex = frame?.scanPageIndex ?? 0;
  const labelledScanPage = getLabelledScanPage(scan.scanPages, scanPageIndex);
  const side = labelledScanPage.isScanSpread && frame ? getScanSpreadSide(frame) : "both";
  if (labelledScanPage.diaryPageLabel !== null)
    return `${scan.label} · S. ${side === "both" ? labelledScanPage.diaryPageLabel : getDiaryPageLabelOfScanSpreadSide(labelledScanPage.diaryPageLabel, side)}`;
  const pdfPage = isPDFName(scan.fileName) ? ` S. ${scanPageIndex + 1}` : "";
  const half = side === "both" ? "" : side === "left" ? " links" : " rechts";
  return `${scan.label}${pdfPage}${half}`;
}

/** Order on one scan page: on double pages first the left page, then the right. */
export function getScanSpreadSideSortKey(
  scanPage: { isScanSpread: boolean },
  frame: { x: number; width: number },
): number {
  return scanPage.isScanSpread && getScanSpreadSide(frame) === "right" ? 1 : 0;
}

/** The label of a counted scan page: one number, or two for a double page (the prefix before both). */
function formatCountedLabel(nextDiaryPage: NonNullable<NextDiaryPage>, isScanSpread: boolean): string {
  const { prefix, diaryPageNumber } = nextDiaryPage;
  return isScanSpread ? `${prefix}${diaryPageNumber}–${prefix}${diaryPageNumber + 1}` : `${prefix}${diaryPageNumber}`;
}

/** Where counting goes on after an entered label. */
function getNextDiaryPageAfter(diaryPageLabel: string): NextDiaryPage {
  const countableLabel = parseCountableLabel(diaryPageLabel);
  if (!countableLabel) return null;
  return {
    prefix: countableLabel.prefix,
    diaryPageNumber: (countableLabel.lastNumber ?? countableLabel.firstNumber) + 1,
  };
}

function parseCountableLabel(diaryPageLabel: string): CountableLabel | null {
  const match = COUNTABLE_LABEL_PATTERN.exec(diaryPageLabel.trim());
  if (!match) return null;
  return {
    prefix: match[1]!,
    firstNumber: Number(match[2]),
    lastNumber: match[4] === undefined ? null : Number(match[4]),
    lastPrefix: match[3] ?? "",
  };
}

/** The label of one half of a double page: “6” and “7” of “6–7”; a label that names no range stays whole. */
function getDiaryPageLabelOfScanSpreadSide(diaryPageLabel: string, side: Exclude<ScanSpreadSide, "both">): string {
  const countableLabel = parseCountableLabel(diaryPageLabel);
  if (countableLabel?.lastNumber == null) return diaryPageLabel;
  if (side === "left") return `${countableLabel.prefix}${countableLabel.firstNumber}`;
  return `${countableLabel.lastPrefix || countableLabel.prefix}${countableLabel.lastNumber}`;
}
