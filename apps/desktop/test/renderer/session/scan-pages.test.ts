/**
 * Scan pages of diary scans (`apps/desktop/src/main/diary/scan-pages.ts`, `view-scan-pages.ts`): numbering, counting on into
 * the following scans, pages without an entry and turned pages, checked against the main process with a project file
 * in a throwaway folder.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { contextKey, ProjectStore } from "@feldspur/core";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { addDiaryEntryFrame, createDiaryEntry, patchDiaryEntry } from "../../../src/main/diary/diary.ts";
import {
  continueScanPageNumbering,
  setScanPageHasNoDiaryEntry,
  setScanPageNumbering,
  setScanPageRotation,
} from "../../../src/main/diary/scan-pages.ts";
import { findHistoryTarget } from "../../../src/main/project/history-target.ts";
import { getSessionView } from "../../../src/main/view/view.ts";
import { getContextLocation } from "../../../src/main/context/context.ts";

let folder: string;
let store: ProjectStore;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "feldspur-scan-pages-"));
  store = ProjectStore.create(join(folder, "t.feldspur"), { projectName: "Test" });
});
afterEach(() => {
  store.close();
  rmSync(folder, { recursive: true, force: true });
});

describe("Numbering of scan pages", () => {
  it("counts on within a scan and, on request, into the following scans", () => {
    // Given: the PDF's three pages are counted
    const { session, pdf, image } = seed();
    store.saveScanPageCount(pdf.id, pdf.sha256, 3);
    // When: its first page is labelled “A1”
    setScanPageNumbering(store, pdf.id, [{ scanPageIndex: 0, ownDiaryPageLabel: " A1 ", isScanSpread: false }]);
    // Then: the PDF counts on, the image after it does not yet
    expect(getDiaryPageLabels(session.id)).toEqual([
      [pdf.id, 0, "A1"],
      [pdf.id, 1, "A2"],
      [pdf.id, 2, "A3"],
      [image.id, 0, null],
    ]);
    // When: counted on into the following scans, then the image goes on where the PDF ends
    continueScanPageNumbering(store, pdf.id);
    expect(getDiaryPageLabels(session.id).at(-1)).toEqual([image.id, 0, "A4"]);
  });

  it("lists the scans and counts on by the number in their short label: T-100 after T-99", () => {
    // Given: two image scans of one diary, collected as the 99th and the 100th
    const session = store.addSession({ title: "Testmarkt", date: "2026-09-14", place: "", extra: {} });
    const device = store.addDevice({ sessionId: session.id, label: "Tagebuch" });
    const base = { sessionId: session.id, deviceId: device.id, originalPath: "/x", sizeBytes: 1, metadata: {} };
    const addImageScan = (label: string, digit: string) =>
      store.addSource({
        ...base,
        sourceKind: "diary",
        label,
        fileName: `${label}.jpg`,
        sha256: digit.padStart(64, "0"),
        durationMs: null,
      });
    const scan100 = addImageScan("T-100", "5");
    const scan99 = addImageScan("T-99", "4");
    const diaryEntryOn100 = createDiaryEntry(store, scan100.id, { x: 0, y: 0, width: 1, height: 0.5 }).diaryEntry;
    const diaryEntryOn99 = createDiaryEntry(store, scan99.id, { x: 0, y: 0, width: 1, height: 0.5 }).diaryEntry;
    setScanPageNumbering(store, scan99.id, [{ scanPageIndex: 0, ownDiaryPageLabel: "12", isScanSpread: null }]);

    // When
    continueScanPageNumbering(store, scan99.id);

    // Then: the task lists T-99 first, and T-100 goes on after it
    expect(getDiaryPageLabels(session.id)).toEqual([
      [scan99.id, 0, "12"],
      [scan100.id, 0, "13"],
    ]);
    // And: its entries are read in that order too
    expect(getSessionView(store, session.id).diaryEntries.map((diaryEntry) => diaryEntry.id)).toEqual([
      diaryEntryOn99.id,
      diaryEntryOn100.id,
    ]);
  });

  it("counts a scan without device on into nothing, not into other scans without device", () => {
    // Given: two image scans without device (only a project file edited elsewhere has such), the first labelled “12”
    const session = store.addSession({ title: "Testmarkt", date: "2026-09-14", place: "", extra: {} });
    const base = { sessionId: session.id, deviceId: null, originalPath: "/x", sizeBytes: 1, metadata: {} };
    const addImageScan = (label: string, digit: string) =>
      store.addSource({
        ...base,
        sourceKind: "diary",
        label,
        fileName: `${label}.jpg`,
        sha256: digit.padStart(64, "0"),
        durationMs: null,
      });
    const firstScan = addImageScan("T-01", "4");
    const secondScan = addImageScan("T-02", "5");
    setScanPageNumbering(store, firstScan.id, [{ scanPageIndex: 0, ownDiaryPageLabel: "12", isScanSpread: null }]);

    // When
    continueScanPageNumbering(store, firstScan.id);

    // Then: the second scan keeps no label of its own
    expect(getDiaryPageLabels(session.id)).toEqual([
      [firstScan.id, 0, "12"],
      [secondScan.id, 0, null],
    ]);
  });

  it("a PDF read as having no page still shows as one scan page", () => {
    // Given
    const { session, pdf } = seed();

    // When
    store.saveScanPageCount(pdf.id, pdf.sha256, 0);

    // Then
    expect(getDiaryPageLabels(session.id).filter(([sourceId]) => sourceId === pdf.id)).toEqual([[pdf.id, 0, null]]);
  });

  it("a range as label makes a double page, a single number a single page", () => {
    const { session, image } = seed();
    // When
    setScanPageNumbering(store, image.id, [{ scanPageIndex: 0, ownDiaryPageLabel: "6–7", isScanSpread: false }]);
    // Then
    expect(getSessionView(store, session.id).scanPages.at(-1)).toMatchObject({
      ownDiaryPageLabel: "6–7",
      diaryPageLabel: "6–7",
      isScanSpread: true,
    });
  });

  it("rejects scan pages that do not exist, too long labels, files that are no diary scan and uncounted PDFs", () => {
    const { pdf, image, photo } = seed();
    expect(() =>
      setScanPageNumbering(store, image.id, [{ scanPageIndex: 1, ownDiaryPageLabel: "2", isScanSpread: null }]),
    ).toThrow("main/scan-pages.scanPageIndex");
    expect(() =>
      setScanPageNumbering(store, image.id, [
        { scanPageIndex: 0, ownDiaryPageLabel: "1".repeat(41), isScanSpread: null },
      ]),
    ).toThrow("main/scan-pages.diaryPageLabelTooLong");
    expect(() => setScanPageHasNoDiaryEntry(store, photo.id, 0, true)).toThrow("main/scan-pages.notDiaryScan");
    // A PDF whose pages are not counted yet cannot pass its end on.
    expect(() => continueScanPageNumbering(store, pdf.id)).toThrow("main/scan-pages.scanPageCountUnknown");
  });
});

describe("State of scan pages", () => {
  it("a scan page is open until it has a diary entry with a time or is marked as having none", () => {
    // Given: the PDF's three pages are counted, with an entry on the first
    const { session, pdf } = seed();
    store.saveScanPageCount(pdf.id, pdf.sha256, 3);
    const diaryEntry = createDiaryEntry(store, pdf.id, { x: 0.1, y: 0.1, width: 0.6, height: 0.2 }).diaryEntry;
    const getStates = () => getSessionView(store, session.id).scanPages.map((scanPage) => scanPage.state);
    // Then: all pages are open, the first one because its entry has no time yet
    expect(getStates()).toEqual(["open", "open", "open", "open"]);
    // When: the entry gets a time and the second page is marked as having no entry
    patchDiaryEntry(store, diaryEntry.id, { notedAtPlainTimeString: "10:30" });
    setScanPageHasNoDiaryEntry(store, pdf.id, 1, true);
    // Then
    expect(getStates()).toEqual(["done", "done", "open", "open"]);
    expect(getSessionView(store, session.id).scanPages[0]).toMatchObject({
      diaryEntryIds: [diaryEntry.id],
      continuedDiaryEntryIds: [],
    });
  });

  it("a scan page keeps how far it is turned", () => {
    const { session, image } = seed();
    // When
    setScanPageRotation(store, image.id, 0, 270);
    // Then
    expect(getSessionView(store, session.id).scanPages.at(-1)!.rotationDegrees).toBe(270);
    expect(() => setScanPageRotation(store, image.id, 0, 45)).toThrow("main/scan-pages.rotationDegrees");
  });

  it.each`
    how                            | drawFrame
    ${"as a new entry"}            | ${(pdfId: string) => createDiaryEntry(store, pdfId, { scanPageIndex: 1, x: 0.1, y: 0.1, width: 0.5, height: 0.2 })}
    ${"as a further frame of one"} | ${(pdfId: string) => addDiaryEntryFrame(store, createDiaryEntry(store, pdfId, { scanPageIndex: 0, x: 0.1, y: 0.1, width: 0.5, height: 0.2 }).diaryEntry.id, pdfId, { scanPageIndex: 1, x: 0.1, y: 0.1, width: 0.5, height: 0.2 })}
  `(
    "a frame drawn $how on a scan page marked as having no diary entry takes the mark away in the same step",
    ({ drawFrame }: { drawFrame: (pdfId: string) => void }) => {
      // Given: the second page is marked as having no entry
      const { session, pdf } = seed();
      store.saveScanPageCount(pdf.id, pdf.sha256, 3);
      setScanPageHasNoDiaryEntry(store, pdf.id, 1, true);
      const getSecondScanPage = () =>
        getSessionView(store, session.id).scanPages.find((scanPage) => scanPage.scanPageIndex === 1)!;

      // When: a frame is drawn on it, as one step
      store.history.record("Rahmen", () => drawFrame(pdf.id));

      // Then: the mark is gone, the page holds the frame's entry
      expect(getSecondScanPage()).toMatchObject({ hasNoDiaryEntry: false, diaryEntryIds: [expect.any(String)] });
      // When: undone, then the page is marked again and has no frame
      store.history.undo();
      expect(getSecondScanPage()).toMatchObject({ hasNoDiaryEntry: true, diaryEntryIds: [] });
    },
  );

  it.each`
    step                     | change
    ${"turning"}             | ${(pdfId: string) => setScanPageRotation(store, pdfId, 1, 90)}
    ${"marking as no entry"} | ${(pdfId: string) => setScanPageHasNoDiaryEntry(store, pdfId, 1, true)}
    ${"numbering"}           | ${(pdfId: string) => setScanPageNumbering(store, pdfId, [{ scanPageIndex: 1, ownDiaryPageLabel: "7", isScanSpread: null }])}
  `(
    "“Zeigen” after undoing $step leads to the scan page, not to the scan in the material",
    ({ change }: { change: (pdfId: string) => void }) => {
      // Given
      const { session, pdf } = seed();
      store.saveScanPageCount(pdf.id, pdf.sha256, 3);
      store.history.record("Schritt", () => change(pdf.id));

      // When
      store.history.undo();

      // Then
      expect(findHistoryTarget(store.history.getLastTouchedRows(), getSessionView(store, session.id))).toEqual({
        kind: "scanPage",
        sourceId: pdf.id,
        scanPageIndex: 1,
      });
    },
  );
});

describe("Location of a diary entry", () => {
  it("numbers the diary entries of one scan page, not of the whole PDF", () => {
    // Given: the PDF's first two scan pages are labelled 1 and 2; one diary entry on the first, two on the second
    const { pdf } = seed();
    store.saveScanPageCount(pdf.id, pdf.sha256, 3);
    setScanPageNumbering(store, pdf.id, [{ scanPageIndex: 0, ownDiaryPageLabel: "1", isScanSpread: false }]);
    const frame = { x: 0.1, width: 0.6, height: 0.2 };
    createDiaryEntry(store, pdf.id, { ...frame, scanPageIndex: 0, y: 0.5 });
    const lower = createDiaryEntry(store, pdf.id, { ...frame, scanPageIndex: 1, y: 0.6 }).diaryEntry;
    const upper = createDiaryEntry(store, pdf.id, { ...frame, scanPageIndex: 1, y: 0.1 }).diaryEntry;
    const getLocation = (diaryEntryId: string) => getContextLocation(store, contextKey.diaryEntry(diaryEntryId));

    // Then: the second scan page counts its own two diary entries, from the top
    expect(getLocation(upper.id)).toMatch(/2, Eintrag 1$/);
    expect(getLocation(lower.id)).toMatch(/2, Eintrag 2$/);
  });
});

/** Made-up session with a diary of a PDF with three pages and an image after it, plus a photo. */
function seed() {
  const session = store.addSession({ title: "Testmarkt", date: "2026-09-14", place: "", extra: {} });
  const device = store.addDevice({ sessionId: session.id, label: "Tagebuch" });
  const base = { sessionId: session.id, originalPath: "/x", sizeBytes: 1, metadata: {}, durationMs: null };
  const pdf = store.addSource({
    ...base,
    deviceId: device.id,
    sourceKind: "diary",
    fileName: "Heft.pdf",
    sha256: "1".padStart(64, "0"),
  });
  const image = store.addSource({
    ...base,
    deviceId: device.id,
    sourceKind: "diary",
    fileName: "S04.jpg",
    sha256: "2".padStart(64, "0"),
  });
  const photo = store.addSource({
    ...base,
    deviceId: null,
    sourceKind: "photo",
    fileName: "IMG.jpg",
    sha256: "3".padStart(64, "0"),
  });
  return { session, pdf, image, photo };
}

/** Label of every scan page of the session, by scan and page. */
function getDiaryPageLabels(sessionId: string) {
  return getSessionView(store, sessionId).scanPages.map((scanPage) => [
    scanPage.sourceId,
    scanPage.scanPageIndex,
    scanPage.diaryPageLabel,
  ]);
}
