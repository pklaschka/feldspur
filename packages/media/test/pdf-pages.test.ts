/**
 * Page count of PDF scans (`packages/media/src/pdf-pages.ts`): counted with pdf.js when collected and afterwards for
 * PDFs collected before, kept per checksum in the cache table `scan_page_counts`.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore, type Source } from "@feldspur/core";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { applyImport, scanPaths } from "../src/import/import.ts";
import { countMissingScanPages, countPDFPages, isPDFJSDrawingSetupWarning } from "../src/pdf-pages.ts";
import { makePDF } from "./fixtures.ts";

let folder: string;
let store: ProjectStore;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "feldspur-pdf-pages-"));
  store = ProjectStore.create(join(folder, "t.feldspur"), { projectName: "Test" });
});
afterEach(() => {
  store.close();
  rmSync(folder, { recursive: true, force: true });
});

describe("Counting the scan pages of a PDF scan", () => {
  it("counts the scan pages of a PDF", async () => {
    expect(await countPDFPages(createPDFScan("Tagebuch.pdf", 3))).toBe(3);
  });

  it("names the file when it is missing or no PDF", async () => {
    const notPDFPath = join(folder, "kaputt.pdf");
    writeFileSync(notPDFPath, "kein PDF");
    await expect(countPDFPages(notPDFPath)).rejects.toMatchObject({
      code: "media/pdf-pages.pdfUnreadable",
      params: { fileName: "kaputt.pdf" },
    });
    await expect(countPDFPages(join(folder, "fehlt.pdf"))).rejects.toMatchObject({
      code: "media/pdf-pages.pdfUnreadable",
    });
  });

  it("counts a PDF while collecting and stores the count with the scan", async () => {
    // Given: a PDF with four pages in the folder being collected
    const pdfPath = createPDFScan("Tagebuch_S01.pdf", 4);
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
    const brokenPDFPath = join(folder, "kaputt.pdf");
    writeFileSync(brokenPDFPath, "kein PDF");
    const imagePath = join(folder, "S03.jpg");
    const { sessionId, scans } = addSessionWithScans(
      createPDFScan("S01.pdf", 2),
      createPDFScan("S02.pdf", 5),
      brokenPDFPath,
      imagePath,
    );
    const uncountablePDFSha256 = new Set<string>();
    // When: the missing counts are filled in
    const counted = await countMissingScanPages(store, sessionId, uncountablePDFSha256);
    // Then: both PDFs have their count; the broken one is remembered, so it is not tried again
    expect(counted).toBe(2);
    expect(store.getScanPageCounts(sessionId)).toEqual(
      new Map([
        [scans[0]!.id, 2],
        [scans[1]!.id, 5],
      ]),
    );
    expect(uncountablePDFSha256).toEqual(new Set([scans[2]!.sha256]));
    // When: asked again, then nothing is left to count
    expect(await countMissingScanPages(store, sessionId, uncountablePDFSha256)).toBe(0);
    // When: the first original is replaced by another file, then its count is read again
    createPDFScan("S01.pdf", 3);
    store.updateSource(scans[0]!.id, { sha256: "9".padStart(64, "0") });
    expect(await countMissingScanPages(store, sessionId, uncountablePDFSha256)).toBe(1);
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
    expect(isPDFJSDrawingSetupWarning(warning)).toBe(isHeldBack);
  });

  it("holds back nothing that is not text", () => {
    expect(isPDFJSDrawingSetupWarning(new Error("Warning: Cannot polyfill `Path2D`"))).toBe(false);
  });
});

/** A PDF with the given number of pages, one line of invented text on each. */
function createPDFScan(fileName: string, scanPageCount: number): string {
  const path = join(folder, fileName);
  makePDF(
    path,
    Array.from({ length: scanPageCount }, (_, scanPageIndex) => [`Seite ${scanPageIndex + 1}`]),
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
      sourceKind: "diary",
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
