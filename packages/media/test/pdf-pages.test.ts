/**
 * Page count of PDF scans (`packages/media/src/pdf-pages.ts`): counted with pdf.js when collected and afterwards for
 * PDFs collected before, kept per checksum in the cache table `scan_page_counts`.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore, type Source } from "@feldspur/core";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { applyImport, scanPaths } from "../src/import.ts";
import { countMissingScanPages, countPdfPages, isPdfjsDrawingSetupWarning } from "../src/pdf-pages.ts";
import { makePdf } from "./fixtures.ts";

let dir: string;
let store: ProjectStore;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "feldspur-pdf-pages-"));
  store = ProjectStore.create(join(dir, "t.feldspur"), { name: "Test" });
});
afterEach(() => {
  store.close();
  rmSync(dir, { recursive: true, force: true });
});

/** A PDF with the given number of pages, one line of invented text on each. */
function createPdfScan(fileName: string, pageCount: number): string {
  const path = join(dir, fileName);
  makePdf(
    path,
    Array.from({ length: pageCount }, (_, pageIndex) => [`Seite ${pageIndex + 1}`]),
  );
  return path;
}

/** A session with diary scans already collected, as before migration 26: no page count stored. */
function addSessionWithScans(...paths: string[]): { sessionId: string; scans: Source[] } {
  const session = store.addSession({ title: "Testmarkt", date: "2026-09-14", place: "", extra: {} });
  const device = store.addDevice({ sessionId: session.id, label: "Tagebuch" });
  const scans = paths.map((path, index) =>
    store.addSource({
      sessionId: session.id,
      deviceId: device.id,
      kind: "diary",
      originalPath: path,
      fileName: path.split("/").at(-1)!,
      sizeBytes: 1,
      sha256: String(index + 1).padStart(64, "0"),
      metadata: {},
      durationMs: null,
    }),
  );
  return { sessionId: session.id, scans };
}

describe("Counting the pages of a PDF scan", () => {
  it("counts the pages of a PDF", async () => {
    expect(await countPdfPages(createPdfScan("Tagebuch.pdf", 3))).toBe(3);
  });

  it("names the file when it is missing or no PDF", async () => {
    const notPdfPath = join(dir, "kaputt.pdf");
    writeFileSync(notPdfPath, "kein PDF");
    await expect(countPdfPages(notPdfPath)).rejects.toMatchObject({
      code: "media/pdf-pages.pdfUnreadable",
      params: { fileName: "kaputt.pdf" },
    });
    await expect(countPdfPages(join(dir, "fehlt.pdf"))).rejects.toMatchObject({
      code: "media/pdf-pages.pdfUnreadable",
    });
  });

  it("counts a PDF while collecting and stores the count with the scan", async () => {
    // Given: a PDF with four pages in the folder being collected
    const pdfPath = createPdfScan("Tagebuch_S01.pdf", 4);
    const session = store.addSession({ title: "Testmarkt", date: "2026-09-14", place: "", extra: {} });
    // When: it is collected and taken over
    const plan = await scanPaths([pdfPath]);
    const { sources } = applyImport(store, session.id, plan);
    // Then: the plan and the project know its four pages
    expect(plan.map((candidate) => [candidate.fileName, candidate.pdfPageCount])).toEqual([["Tagebuch_S01.pdf", 4]]);
    expect(store.getScanPageCounts(session.id)).toEqual(new Map([[sources[0]!.id, 4]]));
  });

  it("counts PDFs collected before once, and leaves out images and unreadable files", async () => {
    // Given: two PDFs, a broken PDF and an image, collected before pages were counted
    const brokenPdfPath = join(dir, "kaputt.pdf");
    writeFileSync(brokenPdfPath, "kein PDF");
    const imagePath = join(dir, "S03.jpg");
    const { sessionId, scans } = addSessionWithScans(
      createPdfScan("S01.pdf", 2),
      createPdfScan("S02.pdf", 5),
      brokenPdfPath,
      imagePath,
    );
    const uncountablePdfSha256 = new Set<string>();
    // When: the missing counts are filled in
    const counted = await countMissingScanPages(store, sessionId, uncountablePdfSha256);
    // Then: both PDFs have their count; the broken one is remembered, so it is not tried again
    expect(counted).toBe(2);
    expect(store.getScanPageCounts(sessionId)).toEqual(
      new Map([
        [scans[0]!.id, 2],
        [scans[1]!.id, 5],
      ]),
    );
    expect(uncountablePdfSha256).toEqual(new Set([scans[2]!.sha256]));
    // When: asked again, then nothing is left to count
    expect(await countMissingScanPages(store, sessionId, uncountablePdfSha256)).toBe(0);
    // When: the first original is replaced by another file, then its count is read anew
    createPdfScan("S01.pdf", 3);
    store.updateSource(scans[0]!.id, { sha256: "9".padStart(64, "0") });
    expect(await countMissingScanPages(store, sessionId, uncountablePdfSha256)).toBe(1);
    expect(store.getScanPageCounts(sessionId).get(scans[0]!.id)).toBe(3);
  });
});

describe("warnings of pdf.js while it loads", () => {
  it.each`
    warning                                                                           | isHeldBack
    ${'Warning: Cannot load "@napi-rs/canvas" package: "Error: Cannot find module".'} | ${true}
    ${'Warning: Cannot access the `require` function: "TypeError: x".'}               | ${true}
    ${"Warning: Cannot polyfill `DOMMatrix`, rendering may be broken."}               | ${true}
    ${"Warning: Cannot polyfill `Path2D`, rendering may be broken."}                  | ${true}
    ${"Warning: Indexing all PDF objects"}                                            | ${false}
    ${"Cannot polyfill `DOMMatrix`"}                                                  | ${false}
    ${"something else entirely"}                                                      | ${false}
  `("holds back “$warning”: $isHeldBack", ({ warning, isHeldBack }) => {
    expect(isPdfjsDrawingSetupWarning(warning)).toBe(isHeldBack);
  });

  it("holds back nothing that is not text", () => {
    expect(isPdfjsDrawingSetupWarning(new Error("Warning: Cannot polyfill `Path2D`"))).toBe(false);
  });
});
