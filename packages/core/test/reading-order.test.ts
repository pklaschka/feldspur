/**
 * Reading order of the diary (`packages/core/src/reading-order.ts`): scans by short label as a number, pages, double
 * pages left before right, top to bottom; entries without a scan last.
 */
import { describe, expect, it } from "vite-plus/test";
import { compareShortLabels, getDiaryEntriesInReadingOrder, getDiaryScansInListOrder } from "../src/reading-order.ts";

describe("Short labels", () => {
  it.each`
    before    | after
    ${"T-99"} | ${"T-100"}
    ${"T-02"} | ${"T-10"}
    ${"F-01"} | ${"T-01"}
  `("$before sorts before $after", ({ before, after }) => {
    expect(compareShortLabels(before, after)).toBeLessThan(0);
  });

  it("lists diary scans by short label as a number, without further images of a page", () => {
    const scans = [createScan("c", "T-100"), createScan("a", "T-99"), createScan("b", "T-99b", "a")];
    expect(getDiaryScansInListOrder(scans).map((scan) => scan.label)).toEqual(["T-99", "T-100"]);
  });
});

describe("Diary entries in reading order", () => {
  it("orders by scan, page, left before right page of a double page, then top to bottom; without a scan last", () => {
    // Given: two scans, the second one a double page, and entries made in a mixed order
    const sources = [createScan("scan100", "T-100"), createScan("scan99", "T-99")];
    const scanPages = [{ sourceId: "scan100", scanPageIndex: 0, ownDiaryPageLabel: "6–7", isScanSpread: true }];
    const diaryEntries = [
      createDiaryEntry("without scan", null),
      createDiaryEntry("T-100 right page, top", "scan100", { x: 0.6, y: 0 }),
      createDiaryEntry("T-100 left page, bottom", "scan100", { x: 0, y: 0.8 }),
      createDiaryEntry("T-99 page 2", "scan99", { scanPageIndex: 1 }),
      createDiaryEntry("T-99 page 1, bottom", "scan99", { y: 0.7 }),
      createDiaryEntry("T-99 page 1, top", "scan99", { y: 0.1 }),
    ];
    // When: they are put in reading order
    const ordered = getDiaryEntriesInReadingOrder(diaryEntries, { sources, scanPages });
    // Then: T-99 before T-100, the left page before the right, the entry without a scan at the end
    expect(ordered.map((diaryEntry) => diaryEntry.name)).toEqual([
      "T-99 page 1, top",
      "T-99 page 1, bottom",
      "T-99 page 2",
      "T-100 left page, bottom",
      "T-100 right page, top",
      "without scan",
    ]);
  });

  it("keeps diary entries without a scan in the order they were made", () => {
    const diaryEntries = [createDiaryEntry("first", null), createDiaryEntry("second", null)];
    const ordered = getDiaryEntriesInReadingOrder(diaryEntries, { sources: [], scanPages: [] });
    expect(ordered.map((diaryEntry) => diaryEntry.name)).toEqual(["first", "second"]);
  });
});

function createScan(id: string, label: string, mainImageId: string | null = null) {
  return {
    id,
    label,
    sourceKind: "diary" as const,
    mainImageId,
  };
}

function createDiaryEntry(
  name: string,
  sourceId: string | null,
  place: { scanPageIndex?: number; x?: number; y?: number } = {},
) {
  return {
    name,
    frames: sourceId
      ? [
          {
            sourceId,
            scanPageIndex: place.scanPageIndex ?? 0,
            x: place.x ?? 0,
            y: place.y ?? 0,
            width: 0.4,
            height: 0.1,
          },
        ]
      : [],
  };
}
