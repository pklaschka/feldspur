/**
 * Page numbering of diary scans (`packages/core/src/pages.ts`): labels like “T-01 · S. 7”, double pages, PDFs,
 * numbering across several scans and suggestions for a frame's page number.
 */
import { describe, expect, it } from "vite-plus/test";
import { continuePages, diaryPageLabel, pageSide, regionPageNo, sideOrder, suggestPageNo } from "../src/pages.ts";

const scan = (over: Partial<{ fileName: string; firstPage: number | null; pageSpread: boolean }> = {}) => ({
  label: "T-01",
  fileName: "Tagebuch_S01.jpg",
  firstPage: null,
  pageSpread: false,
  ...over,
});

describe("page numbering in the diary", () => {
  it("stays at the short label without details (PDF with page number)", () => {
    expect(diaryPageLabel(scan(), { x: 0, w: 1 })).toBe("T-01");
    expect(diaryPageLabel(scan({ fileName: "Scan.pdf" }), { page: 1, x: 0, w: 1 })).toBe("T-01 S. 2");
  });

  it.each`
    x       | w       | seite      | lage
    ${0.05} | ${0.4}  | ${"left"}  | ${"links"}
    ${0.1}  | ${0.43} | ${"left"}  | ${"leicht über den Falz"}
    ${0.52} | ${0.4}  | ${"right"} | ${"rechts"}
    ${0.2}  | ${0.6}  | ${"both"}  | ${"über beide Hälften"}
  `("a frame $lage belongs to $seite on the double page", ({ x, w, seite }) => {
    expect(pageSide({ x, w })).toBe(seite);
  });

  it("names the side of a double page in the short label", () => {
    expect(diaryPageLabel(scan({ pageSpread: true }), { x: 0.6, w: 0.3 })).toBe("T-01 rechts");
  });

  it("counts double pages from the entered page", () => {
    const s = scan({ pageSpread: true, firstPage: 7 });
    expect(diaryPageLabel(s, { x: 0, w: 0.45 })).toBe("T-01 · S. 7");
    expect(diaryPageLabel(s, { x: 0.55, w: 0.45 })).toBe("T-01 · S. 8");
    expect(diaryPageLabel(s, { x: 0, w: 1 })).toBe("T-01 · S. 7–8");
    expect(diaryPageLabel(s)).toBe("T-01 · S. 7–8");
  });

  it("counts on per page in PDFs", () => {
    const s = scan({ fileName: "Heft.pdf", pageSpread: true, firstPage: 1 });
    expect(diaryPageLabel(s, { page: 2, x: 0.6, w: 0.3 })).toBe("T-01 · S. 6");
    expect(diaryPageLabel(scan({ fileName: "Heft.pdf", firstPage: 10 }), { page: 2, x: 0, w: 1 })).toBe("T-01 · S. 12");
  });

  it("takes the left page first on double pages, then the right one", () => {
    expect(sideOrder({ pageSpread: true }, { x: 0.6, w: 0.3 })).toBe(1);
    expect(sideOrder({ pageSpread: true }, { x: 0.1, w: 0.3 })).toBe(0);
    expect(sideOrder({ pageSpread: false }, { x: 0.6, w: 0.3 })).toBe(0);
  });

  it("continues numbering across following scans", () => {
    expect(
      continuePages({ firstPage: 1, pageSpread: true, pdfPages: 1 }, [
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
    const s = scan({ fileName: "Heft.pdf", pageSpread: true, firstPage: 1 });
    expect(diaryPageLabel(s, { page: 2, x: 0.6, w: 0.3, pageNo: 9 })).toBe("T-01 · S. 9");
    expect(regionPageNo(s, { page: 2, x: 0.6, w: 0.3 })).toBe(6);
    expect(regionPageNo(s, { page: 2, x: 0, w: 1 })).toBeNull(); // across both halves
    expect(regionPageNo(scan(), { x: 0, w: 1 })).toBeNull();
  });

  const a = { sourceId: "a", page: 0, x: 0, w: 0.4 };
  it("suggests no page without a previous entry", () => {
    expect(suggestPageNo(null, { region: a, spread: false })).toBeNull();
  });

  it.each`
    fall                                   | naechster                  | doppelseite | vorschlag
    ${"gleicher Scan, gleiche Seite"}      | ${{ ...a, x: 0.1 }}        | ${false}    | ${4}
    ${"Doppelseite von links nach rechts"} | ${{ ...a, x: 0.6 }}        | ${true}     | ${5}
    ${"nächste PDF-Seite"}                 | ${{ ...a, page: 1 }}       | ${false}    | ${5}
    ${"nächster Scan"}                     | ${{ ...a, sourceId: "b" }} | ${false}    | ${5}
  `("suggests after page 4: $fall → p. $vorschlag", ({ naechster, doppelseite, vorschlag }) => {
    expect(
      suggestPageNo({ region: a, pageNo: 4, spread: doppelseite }, { region: naechster, spread: doppelseite }),
    ).toBe(vorschlag);
  });
});
