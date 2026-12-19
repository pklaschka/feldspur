/**
 * Page numbering of diary scans (`packages/core/src/pages.ts`): labels like “T-01 · S. 7”, double pages, PDFs,
 * numbering across several scans and suggestions for a frame's page number.
 */
import { describe, expect, it } from "vite-plus/test";
import {
  getContinuedPages,
  getDiaryPageLabel,
  getPageSide,
  getRegionPageNo,
  getPageSideSortKey,
  suggestPageNo,
} from "../src/pages.ts";

const scan = (over: Partial<{ fileName: string; firstPage: number | null; pageSpread: boolean }> = {}) => ({
  label: "T-01",
  fileName: "Tagebuch_S01.jpg",
  firstPage: null,
  pageSpread: false,
  ...over,
});

describe("page numbering in the diary", () => {
  it("stays at the short label without details (PDF with page number)", () => {
    expect(getDiaryPageLabel(scan(), { x: 0, width: 1 })).toBe("T-01");
    expect(getDiaryPageLabel(scan({ fileName: "Scan.pdf" }), { page: 1, x: 0, width: 1 })).toBe("T-01 S. 2");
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
    expect(getDiaryPageLabel(scan({ pageSpread: true }), { x: 0.6, width: 0.3 })).toBe("T-01 rechts");
  });

  it("counts double pages from the entered page", () => {
    const scanFile = scan({ pageSpread: true, firstPage: 7 });
    expect(getDiaryPageLabel(scanFile, { x: 0, width: 0.45 })).toBe("T-01 · S. 7");
    expect(getDiaryPageLabel(scanFile, { x: 0.55, width: 0.45 })).toBe("T-01 · S. 8");
    expect(getDiaryPageLabel(scanFile, { x: 0, width: 1 })).toBe("T-01 · S. 7–8");
    expect(getDiaryPageLabel(scanFile)).toBe("T-01 · S. 7–8");
  });

  it("counts on per page in PDFs", () => {
    const scanFile = scan({ fileName: "Heft.pdf", pageSpread: true, firstPage: 1 });
    expect(getDiaryPageLabel(scanFile, { page: 2, x: 0.6, width: 0.3 })).toBe("T-01 · S. 6");
    expect(getDiaryPageLabel(scan({ fileName: "Heft.pdf", firstPage: 10 }), { page: 2, x: 0, width: 1 })).toBe(
      "T-01 · S. 12",
    );
  });

  it("takes the left page first on double pages, then the right one", () => {
    expect(getPageSideSortKey({ pageSpread: true }, { x: 0.6, width: 0.3 })).toBe(1);
    expect(getPageSideSortKey({ pageSpread: true }, { x: 0.1, width: 0.3 })).toBe(0);
    expect(getPageSideSortKey({ pageSpread: false }, { x: 0.6, width: 0.3 })).toBe(0);
  });

  it("continues numbering across following scans", () => {
    expect(
      getContinuedPages({ firstPage: 1, pageSpread: true, pdfPages: 1 }, [
        { id: "b", pdfPages: 1 },
        { id: "c", pdfPages: 3 },
        { id: "d", pdfPages: 1 },
      ]),
    ).toEqual([
      { id: "b", firstPage: 3 },
      { id: "c", firstPage: 5 },
      { id: "d", firstPage: 11 },
    ]);
  });

  it("takes a page number entered on the entry before the scan's numbering", () => {
    const scanFile = scan({ fileName: "Heft.pdf", pageSpread: true, firstPage: 1 });
    expect(getDiaryPageLabel(scanFile, { page: 2, x: 0.6, width: 0.3, pageNo: 9 })).toBe("T-01 · S. 9");
    expect(getRegionPageNo(scanFile, { page: 2, x: 0.6, width: 0.3 })).toBe(6);
    expect(getRegionPageNo(scanFile, { page: 2, x: 0, width: 1 })).toBeNull(); // across both halves
    expect(getRegionPageNo(scan(), { x: 0, width: 1 })).toBeNull();
  });

  const region = { sourceId: "a", page: 0, x: 0, width: 0.4 };
  it("suggests no page without a previous entry", () => {
    expect(suggestPageNo(null, { region, spread: false })).toBeNull();
  });

  it.each`
    scenario                          | next                            | spread   | proposal
    ${"gleicher Scan, gleiche Seite"} | ${{ ...region, x: 0.1 }}        | ${false} | ${4}
    ${"spread from left to right"}    | ${{ ...region, x: 0.6 }}        | ${true}  | ${5}
    ${"next PDF page"}                | ${{ ...region, page: 1 }}       | ${false} | ${5}
    ${"next scan"}                    | ${{ ...region, sourceId: "b" }} | ${false} | ${5}
  `("suggests after page 4: $scenario → p. $proposal", ({ next, spread, proposal }) => {
    expect(suggestPageNo({ region, pageNo: 4, spread }, { region: next, spread })).toBe(proposal);
  });
});
