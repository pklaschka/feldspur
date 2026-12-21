/**
 * What the sheet “Seitenzählung von …” (`PageNumberingSheet`) holds while it is open: per scan page of one scan the
 * label typed and whether it shows a double page, and what that counts to. Pure calculation over the counting of the
 * core (`getLabelledScanPages`), tested in `apps/desktop/test/diary-page-numbering.test.ts`.
 */
import { getLabelledScanPages, type LabelledScanPage } from "@feldspur/core/diary-page-labels";
import type { ScanPageNumberingInput, ScanPageView } from "../../../../shared/api.ts";

/** One row of the sheet: a scan page as it is being entered. */
export interface PageNumberingRow {
  /** Image or PDF page of the scan, from 0. */
  scanPageIndex: number;
  /** The label as typed; empty = counted on from the scan page before. */
  typedDiaryPageLabel: string;
  /** Entered by the box “Doppelseite”; `null` = from the label (a range is a double page), else like the page before. */
  isScanSpread: boolean | null;
}

/** The rows as the core counts them: an empty field enters no label. */
const toScanPageLabelInputs = (rows: readonly PageNumberingRow[]) =>
  rows.map(({ scanPageIndex, typedDiaryPageLabel, isScanSpread }) => ({
    scanPageIndex,
    ownDiaryPageLabel: typedDiaryPageLabel.trim() || null,
    isScanSpread,
  }));

/**
 * What the rows count to: per scan page the label it is called by (the placeholder of an empty field) and whether it
 * shows a double page (the box “Doppelseite”).
 *
 * @returns One entry per row, in the order of the rows.
 */
export function getCountedRows(rows: readonly PageNumberingRow[]): LabelledScanPage[] {
  return getLabelledScanPages(toScanPageLabelInputs(rows), rows.length);
}

/**
 * The rows the sheet opens with, from the scan pages of one scan as the session's view has them. The view says only
 * whether a page shows a double page, not whether that was entered; a page gets an entry where counting alone would
 * say otherwise, so taking the rows over unchanged changes nothing.
 *
 * @param scanPages The scan pages of the scan, in page order.
 */
export function getInitialRows(scanPages: readonly ScanPageView[]): PageNumberingRow[] {
  const rows: PageNumberingRow[] = scanPages.map((scanPage) => ({
    scanPageIndex: scanPage.scanPageIndex,
    typedDiaryPageLabel: scanPage.ownDiaryPageLabel ?? "",
    isScanSpread: null,
  }));
  for (const [rowIndex, scanPage] of scanPages.entries()) {
    // Counting runs from the front: each page sees the entries made for the pages before it.
    const countedRow = getLabelledScanPages(toScanPageLabelInputs(rows), rowIndex + 1)[rowIndex]!;
    if (countedRow.isScanSpread !== scanPage.isScanSpread)
      rows[rowIndex] = { ...rows[rowIndex]!, isScanSpread: scanPage.isScanSpread };
  }
  return rows;
}

/** The rows with a label typed for one scan page; whether it is a double page then follows from the label. */
export function getRowsWithTypedLabel(
  rows: readonly PageNumberingRow[],
  scanPageIndex: number,
  typedDiaryPageLabel: string,
): PageNumberingRow[] {
  return rows.map((row) =>
    row.scanPageIndex === scanPageIndex ? { ...row, typedDiaryPageLabel, isScanSpread: null } : row,
  );
}

/** The rows with the box “Doppelseite” of one scan page ticked or not. */
export function getRowsWithScanSpread(
  rows: readonly PageNumberingRow[],
  scanPageIndex: number,
  isScanSpread: boolean,
): PageNumberingRow[] {
  return rows.map((row) => (row.scanPageIndex === scanPageIndex ? { ...row, isScanSpread } : row));
}

/**
 * The rows after “Fortlaufend ab S. 2 zählen”: every label but the first is emptied, so all pages count on from the
 * first. What is entered about double pages stays.
 */
export function getRowsCountingFromFirst(rows: readonly PageNumberingRow[]): PageNumberingRow[] {
  return rows.map((row, rowIndex) => (rowIndex === 0 ? row : { ...row, typedDiaryPageLabel: "" }));
}

/**
 * Whether “Fortlaufend ab S. … zählen” has anything to do: more than one page, and a first label that can be counted
 * on (“4”, “A1”, “2–3”; not “Umschlag”, after which the other pages would lose their labels).
 */
export function canCountFromFirst(rows: readonly PageNumberingRow[]): boolean {
  return rows.length > 1 && getCountedRows(getRowsCountingFromFirst(rows))[1]?.diaryPageLabel != null;
}

/** The rows as the main process takes them (`setScanPageNumbering`). */
export function toScanPageNumberingInput(rows: readonly PageNumberingRow[]): ScanPageNumberingInput[] {
  return toScanPageLabelInputs(rows);
}
