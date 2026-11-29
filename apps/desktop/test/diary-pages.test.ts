/**
 * Tagebuch-Editor: welche Quellen als Seiten zum Blättern zählen (Bilder, PDF-Seiten) und wie eine Seite in die Ansicht
 * eingepasst wird (`apps/desktop/src/renderer/diary/pages.ts`).
 */
import { describe, expect, it } from "vite-plus/test";
import { fitBox, navPages, openedPage, sKey } from "../src/renderer/diary/pages.ts";
import type { SourceRow } from "../src/shared/api.ts";

// Erfundenes Beispiel, keine Forschungsdaten.
const diary = (o: Partial<SourceRow> & { id: string }) =>
  ({
    label: o.id.toUpperCase(),
    kind: "diary",
    partOf: null,
    isPdf: false,
    pageSpread: false,
    firstPage: null,
    ...o,
  }) as SourceRow;

describe("navPages", () => {
  it("ein Bild mit weiteren Bildern ist eine Seite, sortiert nach Kurzzeichen; andere Arten fehlen", () => {
    const rows = [
      diary({ id: "t-02" }),
      diary({ id: "t-01" }),
      diary({ id: "t-01b", partOf: "t-01" }),
      { ...diary({ id: "f" }), kind: "photo" } as SourceRow,
    ];
    const pages = navPages(rows, new Map());
    expect(pages.map((p) => [p.key, p.label, p.surfaces.map((s) => s.sourceId)])).toEqual([
      ["t-01#0", "T-01", ["t-01", "t-01b"]],
      ["t-02#0", "T-02", ["t-02"]],
    ]);
  });

  it("ein PDF hat je Seite einen Eintrag, weitere Bilder hängen an der letzten Seite", () => {
    const rows = [diary({ id: "scan", isPdf: true }), diary({ id: "rueck", partOf: "scan" })];
    const pages = navPages(rows, new Map([["scan", 3]]));
    expect(pages.map((p) => [p.key, p.label, p.surfaces.map(sKey)])).toEqual([
      ["scan#0", "SCAN S. 1", ["scan#0"]],
      ["scan#1", "SCAN S. 2", ["scan#1"]],
      ["scan#2", "SCAN S. 3", ["scan#2", "rueck#0"]],
    ]);
  });

  it("PDF mit unbekannter Seitenzahl zählt als eine Seite", () => {
    const pages = navPages([diary({ id: "scan", isPdf: true })], new Map());
    expect(pages.map((p) => p.label)).toEqual(["SCAN"]);
  });
});

describe("fitBox", () => {
  it.each`
    flaeche               | mehrereBilder | bild                  | fall
    ${{ w: 0, h: 500 }}   | ${false}      | ${{ w: 0, h: 0 }}     | ${"noch nicht gemessen: nichts"}
    ${{ w: 800, h: 600 }} | ${false}      | ${{ w: 768, h: 568 }} | ${"Innenabstand ab"}
    ${{ w: 800, h: 600 }} | ${true}       | ${{ w: 768, h: 544 }} | ${"bei mehreren Bildern Platz für die Beschriftung"}
    ${{ w: 100, h: 100 }} | ${true}       | ${{ w: 200, h: 200 }} | ${"nie unter 200 px"}
  `("$fall", ({ flaeche, mehrereBilder, bild }) => {
    expect(fitBox(flaeche, mehrereBilder)).toEqual(bild);
  });
});

describe("openedPage", () => {
  // Angenommen: ein PDF mit drei Seiten und einem angehängten Bild, dazu ein einzelnes Bild mit Rückseite
  const rows = [
    diary({ id: "scan", isPdf: true }),
    diary({ id: "rueck", partOf: "scan" }),
    diary({ id: "t-01" }),
    diary({ id: "t-01b", partOf: "t-01" }),
  ];
  const region = (sourceId: string, page: number) => ({ sourceId, page, x: 0, y: 0, w: 1, h: 1 });
  const entries = [
    { id: "e-pdf", regions: [region("scan", 2)] },
    { id: "e-rueck", regions: [region("t-01b", 0)] },
    { id: "e-leer", regions: [] },
  ] as unknown as Parameters<typeof openedPage>[2];

  it("öffnet zum Eintrag die Seite seines ersten Rahmens, auch mitten im PDF, und wählt ihn", () => {
    const pages = navPages(rows, new Map([["scan", 3]]));
    expect(openedPage(pages, rows, entries, "e-pdf")).toEqual({ key: "scan#2", mainId: "scan", entryId: "e-pdf" });
    // Rahmen auf einem angehängten Bild: die Seite, an der es hängt
    expect(openedPage(pages, rows, entries, "e-rueck")).toEqual({ key: "t-01#0", mainId: "t-01", entryId: "e-rueck" });
  });

  it("kennt die PDF-Seite schon, bevor das PDF gezählt ist", () => {
    // Wenn: die Seitenzahl noch nicht geladen ist (alle PDF zählen zunächst eine Seite)
    const pages = navPages(rows, new Map());
    // Dann: steht der Schlüssel trotzdem fest und passt, sobald die Seiten da sind
    expect(openedPage(pages, rows, entries, "e-pdf").key).toBe("scan#2");
  });

  it("öffnet zu einer Quelle ihre erste Seite, ohne einen Eintrag zu wählen", () => {
    const pages = navPages(rows, new Map([["scan", 3]]));
    expect(openedPage(pages, rows, entries, "scan")).toEqual({ key: "scan#0", mainId: "scan", entryId: null });
    expect(openedPage(pages, rows, entries, "t-01b")).toEqual({ key: "t-01#0", mainId: "t-01", entryId: null });
  });
});
