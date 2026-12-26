/**
 * Page numbering of diary scans (`packages/core/src/diary-page-labels.ts`): labels like “T-01 · S. 7”, double pages,
 * PDFs, labels counted on over scan pages, numbering across several scans and suggestions for a frame's page number.
 */
import { describe, expect, it } from "vite-plus/test";
import {
  countDiaryPagesInLabel,
  getFirstDiaryPageLabelsOfFollowingScans,
  getScanAndDiaryPageLabel,
  getScanSpreadSide,
  getScanSpreadSideSortKey,
  getDiaryPageLabelOfFrame,
  getLabelledScanPages,
  type ScanPageLabelInput,
} from "../src/diary-page-labels.ts";

describe("labels of scan pages", () => {
  it.each`
    entered                             | labels
    ${[enter(0, "4")]}                  | ${["4", "5", "6"]}
    ${[enter(0, "6–7")]}                | ${["6–7", "8–9", "10–11"]}
    ${[enter(0, "A1")]}                 | ${["A1", "A2", "A3"]}
    ${[enter(0, "Umschlag")]}           | ${["Umschlag", null, null]}
    ${[enter(1, "1")]}                  | ${[null, "1", "2"]}
    ${[enter(0, "1"), enter(2, "A1")]}  | ${["1", "2", "A1"]}
    ${[enter(0, "12a"), enter(2, "3")]} | ${["12a", null, "3"]}
  `("count on from $entered as $labels", ({ entered, labels }) => {
    expect(getLabels(entered, 3)).toEqual(labels);
  });

  it("counts double pages in twos, from the page where they are entered on", () => {
    expect(getLabelledScanPages([enter(0, "1"), enter(1, null, true)], 3)).toEqual([
      { scanPageIndex: 0, diaryPageLabel: "1", isScanSpread: false },
      { scanPageIndex: 1, diaryPageLabel: "2–3", isScanSpread: true },
      { scanPageIndex: 2, diaryPageLabel: "4–5", isScanSpread: true },
    ]);
  });

  it("counts double pages with a prefix before both numbers", () => {
    expect(getLabels([enter(0, "A1–A2", true)], 2)).toEqual(["A1–A2", "A3–A4"]);
  });

  it.each`
    label         | diaryPagesInLabel
    ${"6–7"}      | ${2}
    ${"6-7"}      | ${2}
    ${"A1–2"}     | ${2}
    ${"6"}        | ${1}
    ${"Umschlag"} | ${null}
  `("a scan page entered as “$label” names $diaryPagesInLabel diary pages", ({ label, diaryPagesInLabel }) => {
    expect(countDiaryPagesInLabel(label)).toBe(diaryPagesInLabel);
  });

  it("continues numbering across following scans, as if they were one notebook", () => {
    // Given: a double page from 1 on, then an image, a PDF of three pages and an image
    const start = { scanPages: [enter(0, "1–2", true)], scanPageCount: 1 };
    const following = [
      { id: "b", scanPages: [], scanPageCount: 1 },
      { id: "c", scanPages: [enter(0, "99")], scanPageCount: 3 },
      { id: "d", scanPages: [], scanPageCount: 1 },
    ];
    // Then: each following scan begins where the one before ends; a label entered before is replaced
    expect(getFirstDiaryPageLabelsOfFollowingScans(start, following)).toEqual([
      { id: "b", ownDiaryPageLabel: "3–4", isScanSpread: true },
      { id: "c", ownDiaryPageLabel: "5–6", isScanSpread: true },
      { id: "d", ownDiaryPageLabel: "11–12", isScanSpread: true },
    ]);
  });
});

describe("page numbering in the diary", () => {
  it("stays at the short label without details (PDF with scan page number)", () => {
    expect(getScanAndDiaryPageLabel(scan(), { scanPageIndex: 0, x: 0, width: 1 })).toBe("T-01");
    expect(getScanAndDiaryPageLabel(scan([], "Scan.pdf"), { scanPageIndex: 1, x: 0, width: 1 })).toBe("T-01 S. 2");
  });

  it.each`
    x       | width   | page       | position
    ${0.05} | ${0.4}  | ${"left"}  | ${"on the left"}
    ${0.1}  | ${0.43} | ${"left"}  | ${"slightly across the fold"}
    ${0.52} | ${0.4}  | ${"right"} | ${"on the right"}
    ${0.2}  | ${0.6}  | ${"both"}  | ${"across both halves"}
  `("a frame $position belongs to $page on the double page", ({ x, width, page }) => {
    expect(getScanSpreadSide({ x, width })).toBe(page);
  });

  it("names the side of a double page in the short label", () => {
    expect(getScanAndDiaryPageLabel(scan([enter(0, null, true)]), { scanPageIndex: 0, x: 0.6, width: 0.3 })).toBe(
      "T-01 rechts",
    );
  });

  it("names the half of a double page a frame lies on", () => {
    const scanFile = scan([enter(0, "7–8", true)]);
    expect(getScanAndDiaryPageLabel(scanFile, { scanPageIndex: 0, x: 0, width: 0.45 })).toBe("T-01 · S. 7");
    expect(getScanAndDiaryPageLabel(scanFile, { scanPageIndex: 0, x: 0.55, width: 0.45 })).toBe("T-01 · S. 8");
    expect(getScanAndDiaryPageLabel(scanFile, { scanPageIndex: 0, x: 0, width: 1 })).toBe("T-01 · S. 7–8");
    expect(getScanAndDiaryPageLabel(scanFile)).toBe("T-01 · S. 7–8");
  });

  it("counts on per scan page in PDFs, also with labels that are no plain number", () => {
    expect(
      getScanAndDiaryPageLabel(scan([enter(0, "1–2", true)], "Heft.pdf"), { scanPageIndex: 2, x: 0.6, width: 0.3 }),
    ).toBe("T-01 · S. 6");
    expect(getScanAndDiaryPageLabel(scan([enter(0, "10")], "Heft.pdf"), { scanPageIndex: 2, x: 0, width: 1 })).toBe(
      "T-01 · S. 12",
    );
    expect(getScanAndDiaryPageLabel(scan([enter(0, "A1")], "Heft.pdf"), { scanPageIndex: 1, x: 0, width: 1 })).toBe(
      "T-01 · S. A2",
    );
  });

  it("takes the left page first on double pages, then the right one", () => {
    expect(getScanSpreadSideSortKey({ isScanSpread: true }, { x: 0.6, width: 0.3 })).toBe(1);
    expect(getScanSpreadSideSortKey({ isScanSpread: true }, { x: 0.1, width: 0.3 })).toBe(0);
    expect(getScanSpreadSideSortKey({ isScanSpread: false }, { x: 0.6, width: 0.3 })).toBe(0);
  });

  it("takes a diary page number entered on the diary entry before the scan's numbering", () => {
    const scanPages = [enter(0, "1–2", true)];
    expect(
      getScanAndDiaryPageLabel(scan(scanPages, "Heft.pdf"), {
        scanPageIndex: 2,
        x: 0.6,
        width: 0.3,
        diaryPageNumber: 9,
      }),
    ).toBe("T-01 · S. 9");
    expect(getDiaryPageLabelOfFrame(scanPages, { scanPageIndex: 2, x: 0.6, width: 0.3 })).toBe("6");
    expect(getDiaryPageLabelOfFrame(scanPages, { scanPageIndex: 2, x: 0, width: 1 })).toBe("5–6");
    expect(getDiaryPageLabelOfFrame([], { scanPageIndex: 0, x: 0, width: 1 })).toBeNull();
  });
});

/** What is entered for one scan page: a label, a double page, or both. */
function enter(
  scanPageIndex: number,
  ownDiaryPageLabel: string | null,
  isScanSpread: boolean | null = null,
): ScanPageLabelInput {
  return {
    scanPageIndex,
    ownDiaryPageLabel,
    isScanSpread,
  };
}

function scan(scanPages: ScanPageLabelInput[] = [], fileName = "Tagebuch_S01.jpg") {
  return {
    label: "T-01",
    fileName,
    scanPages,
  };
}

/** The labels of the scan pages, in page order. */
function getLabels(scanPages: ScanPageLabelInput[], scanPageCount: number) {
  return getLabelledScanPages(scanPages, scanPageCount).map((labelledScanPage) => labelledScanPage.diaryPageLabel);
}
