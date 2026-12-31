/**
 * What the sheet “Seitenzählung” holds while it is open (`rooms/timeline/tasks/diary/pageNumbering/pageNumbering.ts`): the rows it opens
 * with, and what typing and ticking change.
 */
import { describe, expect, it } from "vite-plus/test";
import {
  canCountFromFirst,
  getCountedRows,
  getInitialRows,
  getRowsCountingFromFirst,
  getRowsWithScanSpread,
  getRowsWithTypedLabel,
  toScanPageLabelInputs,
} from "../../../../../../src/renderer/rooms/timeline/tasks/diary/pageNumbering/pageNumbering.ts";
import type { ScanPageView } from "../../../../../../src/shared/api/index.ts";

describe("page numbering sheet", () => {
  it("opens with the labels entered and enters a double page only where counting alone would say otherwise", () => {
    // Given: “2–3”, then two pages counted on as double pages, then a single page counted on, then “A1”
    const rows = getInitialRows([
      createScanPage(0, "2–3", true),
      createScanPage(1, null, true),
      createScanPage(2, null, false),
      createScanPage(3, null, false),
      createScanPage(4, "A1", false),
    ]);

    // Then
    expect(rows.map((row) => [row.typedDiaryPageLabel, row.isScanSpread])).toEqual([
      ["2–3", null],
      ["", null],
      ["", false],
      ["", null],
      ["A1", null],
    ]);
    expect(getLabels(rows)).toEqual(["2–3", "4–5", "6", "7", "A1"]);
  });

  it("lets a typed label decide about the double page, and the box override it", () => {
    // Given
    const rows = getInitialRows([createScanPage(0, "1", false), createScanPage(1, null, false)]);

    // When: a range is typed on the first page
    const withRange = getRowsWithTypedLabel(rows, 0, "4–5");

    // Then: both pages are double pages
    expect(getCountedRows(withRange).map((countedRow) => countedRow.isScanSpread)).toEqual([true, true]);
    expect(getLabels(withRange)).toEqual(["4–5", "6–7"]);

    // When: the second page is ticked off as a double page
    const withSingleDiaryPage = getRowsWithScanSpread(withRange, 1, false);

    // Then
    expect(getLabels(withSingleDiaryPage)).toEqual(["4–5", "6"]);
  });

  it("empties every label but the first for “Fortlaufend ab S. … zählen”, and hands empty fields over as none", () => {
    // Given
    const rows = getInitialRows([createScanPage(0, "2", false), createScanPage(1, "9", false)]);

    // When
    const countingRows = getRowsCountingFromFirst(rows);

    // Then
    expect(getLabels(countingRows)).toEqual(["2", "3"]);
    expect(toScanPageLabelInputs(countingRows)).toEqual([
      { scanPageIndex: 0, ownDiaryPageLabel: "2", isScanSpread: null },
      { scanPageIndex: 1, ownDiaryPageLabel: null, isScanSpread: null },
    ]);
  });

  it("takes over the numbering of scenario T-04: 3, 4, 5, 6–7, A1, typed on three of five scan pages", () => {
    // Given: five scan pages that know no numbering yet
    let rows = getInitialRows([0, 1, 2, 3, 4].map((scanPageIndex) => createScanPage(scanPageIndex, null, false)));

    // When: “3” is typed on the first, “6–7” on the fourth and “A1” on the fifth
    rows = getRowsWithTypedLabel(rows, 0, "3");
    rows = getRowsWithTypedLabel(rows, 3, "6–7");
    rows = getRowsWithTypedLabel(rows, 4, "A1");

    // Then: the pages in between count on, the fourth is a double page
    expect(getLabels(rows)).toEqual(["3", "4", "5", "6–7", "A1"]);
    expect(getCountedRows(rows).map((countedRow) => countedRow.isScanSpread)).toEqual([
      false,
      false,
      false,
      true,
      false,
    ]);
  });

  it.each`
    firstLabel    | scanPageCount | isOffered
    ${"2"}        | ${2}          | ${true}
    ${"A1"}       | ${2}          | ${true}
    ${"Umschlag"} | ${2}          | ${false}
    ${"2"}        | ${1}          | ${false}
  `(
    "offers “Fortlaufend ab S. … zählen” after “$firstLabel” on $scanPageCount scan pages: $isOffered",
    ({ firstLabel, scanPageCount, isOffered }: { firstLabel: string; scanPageCount: number; isOffered: boolean }) => {
      const scanPages = Array.from({ length: scanPageCount }, (_, scanPageIndex) =>
        createScanPage(scanPageIndex, scanPageIndex === 0 ? firstLabel : null, false),
      );
      expect(canCountFromFirst(getInitialRows(scanPages))).toBe(isOffered);
    },
  );
});

/** A scan page of one scan as the session's view has it. */
function createScanPage(scanPageIndex: number, ownDiaryPageLabel: string | null, isScanSpread: boolean): ScanPageView {
  return {
    sourceId: "t2",
    scanPageIndex,
    diaryPageLabel: null,
    ownDiaryPageLabel,
    isScanSpread,
    rotationDegrees: 0,
    hasNoDiaryEntry: false,
    diaryEntryIds: [],
    continuedDiaryEntryIds: [],
    state: "open",
  };
}

function getLabels(rows: Parameters<typeof getCountedRows>[0]) {
  return getCountedRows(rows).map((countedRow) => countedRow.diaryPageLabel);
}
