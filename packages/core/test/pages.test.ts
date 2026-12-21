/**
 * Page numbering of diary scans (`packages/core/src/pages.ts`): labels like “T-01 · S. 7”, double pages, PDFs,
 * labels counted on over scan pages, numbering across several scans and suggestions for a frame's page number.
 */
import { describe, expect, it } from "vite-plus/test";
import {
  countPagesInLabel,
  getContinuedPageLabels,
  getDiaryPageLabel,
  getPageSide,
  getPageSideSortKey,
  getRegionPageLabel,
  getScanPageLabels,
  suggestPageNo,
  type ScanPageNumbering,
} from "../src/pages.ts";

/** What is entered for one scan page: a label, a double page, or both. */
const enter = (
  scanPageIndex: number,
  ownPageLabel: string | null,
  isSpread: boolean | null = null,
): ScanPageNumbering => ({
  scanPageIndex,
  ownPageLabel,
  isSpread,
});

const scan = (scanPages: ScanPageNumbering[] = [], fileName = "Tagebuch_S01.jpg") => ({
  label: "T-01",
  fileName,
  scanPages,
});

/** The labels of the scan pages, in page order. */
const getLabels = (scanPages: ScanPageNumbering[], scanPageCount: number) =>
  getScanPageLabels(scanPages, scanPageCount).map((countedPage) => countedPage.pageLabel);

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
    expect(getScanPageLabels([enter(0, "1"), enter(1, null, true)], 3)).toEqual([
      { scanPageIndex: 0, pageLabel: "1", isSpread: false },
      { scanPageIndex: 1, pageLabel: "2–3", isSpread: true },
      { scanPageIndex: 2, pageLabel: "4–5", isSpread: true },
    ]);
  });

  it("counts double pages with a prefix before both numbers", () => {
    expect(getLabels([enter(0, "A1–A2", true)], 2)).toEqual(["A1–A2", "A3–A4"]);
  });

  it.each`
    label         | pagesInLabel
    ${"6–7"}      | ${2}
    ${"6-7"}      | ${2}
    ${"A1–2"}     | ${2}
    ${"6"}        | ${1}
    ${"Umschlag"} | ${null}
  `("a page entered as “$label” names $pagesInLabel pages of the notebook", ({ label, pagesInLabel }) => {
    expect(countPagesInLabel(label)).toBe(pagesInLabel);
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
    expect(getContinuedPageLabels(start, following)).toEqual([
      { id: "b", ownPageLabel: "3–4", isSpread: true },
      { id: "c", ownPageLabel: "5–6", isSpread: true },
      { id: "d", ownPageLabel: "11–12", isSpread: true },
    ]);
  });
});

describe("page numbering in the diary", () => {
  it("stays at the short label without details (PDF with page number)", () => {
    expect(getDiaryPageLabel(scan(), { scanPageIndex: 0, x: 0, width: 1 })).toBe("T-01");
    expect(getDiaryPageLabel(scan([], "Scan.pdf"), { scanPageIndex: 1, x: 0, width: 1 })).toBe("T-01 S. 2");
  });

  it.each`
    x       | width   | page       | position
    ${0.05} | ${0.4}  | ${"left"}  | ${"on the left"}
    ${0.1}  | ${0.43} | ${"left"}  | ${"slightly across the fold"}
    ${0.52} | ${0.4}  | ${"right"} | ${"on the right"}
    ${0.2}  | ${0.6}  | ${"both"}  | ${"across both halves"}
  `("a frame $position belongs to $page on the double page", ({ x, width, page }) => {
    expect(getPageSide({ x, width })).toBe(page);
  });

  it("names the side of a double page in the short label", () => {
    expect(getDiaryPageLabel(scan([enter(0, null, true)]), { scanPageIndex: 0, x: 0.6, width: 0.3 })).toBe(
      "T-01 rechts",
    );
  });

  it("names the half of a double page a frame lies on", () => {
    const scanFile = scan([enter(0, "7–8", true)]);
    expect(getDiaryPageLabel(scanFile, { scanPageIndex: 0, x: 0, width: 0.45 })).toBe("T-01 · S. 7");
    expect(getDiaryPageLabel(scanFile, { scanPageIndex: 0, x: 0.55, width: 0.45 })).toBe("T-01 · S. 8");
    expect(getDiaryPageLabel(scanFile, { scanPageIndex: 0, x: 0, width: 1 })).toBe("T-01 · S. 7–8");
    expect(getDiaryPageLabel(scanFile)).toBe("T-01 · S. 7–8");
  });

  it("counts on per page in PDFs, also with labels that are no plain number", () => {
    expect(getDiaryPageLabel(scan([enter(0, "1–2", true)], "Heft.pdf"), { scanPageIndex: 2, x: 0.6, width: 0.3 })).toBe(
      "T-01 · S. 6",
    );
    expect(getDiaryPageLabel(scan([enter(0, "10")], "Heft.pdf"), { scanPageIndex: 2, x: 0, width: 1 })).toBe(
      "T-01 · S. 12",
    );
    expect(getDiaryPageLabel(scan([enter(0, "A1")], "Heft.pdf"), { scanPageIndex: 1, x: 0, width: 1 })).toBe(
      "T-01 · S. A2",
    );
  });

  it("takes the left page first on double pages, then the right one", () => {
    expect(getPageSideSortKey({ isSpread: true }, { x: 0.6, width: 0.3 })).toBe(1);
    expect(getPageSideSortKey({ isSpread: true }, { x: 0.1, width: 0.3 })).toBe(0);
    expect(getPageSideSortKey({ isSpread: false }, { x: 0.6, width: 0.3 })).toBe(0);
  });

  it("takes a page number entered on the entry before the scan's numbering", () => {
    const scanPages = [enter(0, "1–2", true)];
    expect(getDiaryPageLabel(scan(scanPages, "Heft.pdf"), { scanPageIndex: 2, x: 0.6, width: 0.3, pageNo: 9 })).toBe(
      "T-01 · S. 9",
    );
    expect(getRegionPageLabel(scanPages, { scanPageIndex: 2, x: 0.6, width: 0.3 })).toBe("6");
    expect(getRegionPageLabel(scanPages, { scanPageIndex: 2, x: 0, width: 1 })).toBe("5–6");
    expect(getRegionPageLabel([], { scanPageIndex: 0, x: 0, width: 1 })).toBeNull();
  });

  const frame = { sourceId: "a", scanPageIndex: 0, x: 0, width: 0.4 };
  it("suggests no page without a previous entry", () => {
    expect(suggestPageNo(null, { frame, spread: false })).toBeNull();
  });

  it.each`
    scenario                          | next                              | spread   | proposal
    ${"gleicher Scan, gleiche Seite"} | ${{ ...frame, x: 0.1 }}           | ${false} | ${4}
    ${"spread from left to right"}    | ${{ ...frame, x: 0.6 }}           | ${true}  | ${5}
    ${"next PDF page"}                | ${{ ...frame, scanPageIndex: 1 }} | ${false} | ${5}
    ${"next scan"}                    | ${{ ...frame, sourceId: "b" }}    | ${false} | ${5}
  `("suggests after page 4: $scenario → p. $proposal", ({ next, spread, proposal }) => {
    expect(suggestPageNo({ frame, pageNo: 4, spread }, { frame: next, spread })).toBe(proposal);
  });
});
