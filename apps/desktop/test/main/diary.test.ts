/**
 * Type up diary: entries with noted-at time and frames on the pages, page numbers and lookback
 * (`apps/desktop/src/main/diary/diary.ts`), checked against the main process with a project file in a throwaway folder.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { toPlainTimeString, ProjectStore } from "@feldspur/core";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { createContextText } from "../../src/main/session/context.ts";
import {
  addDiaryEntryFrame,
  createDiaryEntry,
  createDiaryEntryWithoutScan,
  deleteDiaryEntry,
  moveDiaryEntryFrame,
  patchDiaryEntry,
  removeDiaryEntryFrame,
  setDiaryEntryFrameDiaryPageNumber,
} from "../../src/main/diary/diary.ts";
import { setDiaryEntryTranscribed } from "../../src/main/diary/diary-transcribed.ts";
import { continueScanPageNumbering, setScanPageNumbering } from "../../src/main/diary/scan-pages.ts";
import { getSessionView } from "../../src/main/view/view.ts";

let folder: string;
let store: ProjectStore;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "feldspur-diary-"));
  store = ProjectStore.create(join(folder, "t.feldspur"), { projectName: "Test" });
});
afterEach(() => {
  store.close();
  rmSync(folder, { recursive: true, force: true });
});

describe("Typing up the diary", () => {
  it("two diary entries on one scan page, each with its own time", () => {
    const { session, p1 } = seed();
    // When: one entry each with its own time is created at the bottom and at the top of the page
    const lowerDiaryEntry = createDiaryEntry(store, p1.id, { x: 0.1, y: 0.5, width: 0.8, height: 0.3 }).diaryEntry;
    const upperDiaryEntry = createDiaryEntry(store, p1.id, { x: 0.1, y: 0.1, width: 0.8, height: 0.3 }).diaryEntry;
    patchDiaryEntry(store, lowerDiaryEntry.id, {
      notedAtPlainTimeString: "14:23",
      shortText: "Streit am Käsestand",
      diaryEntryMode: "short",
    });
    patchDiaryEntry(store, upperDiaryEntry.id, {
      notedAtPlainTimeString: "14:05",
      lookbackMinutes: 5,
      fullText: "Ankunft, viel los.",
      diaryEntryMode: "full",
    });
    const sessionView = getSessionView(store, session.id);
    // Then: they are numbered by position on the page, top first
    expect(sessionView.diaryEntries.map((diaryEntry) => [diaryEntry.diaryEntryNumberInSession, diaryEntry.id])).toEqual(
      [
        [1, upperDiaryEntry.id],
        [2, lowerDiaryEntry.id],
      ],
    );
    // Then: each lookback reaches back before its noted-at time, 15 minutes if not given
    const [first, second] = sessionView.diaryEntries;
    expect(first!.lookbackRange).toEqual({
      startPlainDateTimeMs: expect.any(Number),
      endPlainDateTimeMs: expect.any(Number),
    });
    expect(toPlainTimeString(first!.lookbackRange!.startPlainDateTimeMs)).toBe("14:00:00");
    expect(toPlainTimeString(second!.lookbackRange!.startPlainDateTimeMs)).toBe("14:08:00"); // 15 Min. Standard
    expect(second!.shortText).toBe("Streit am Käsestand");
    // Then: the page stands from the first to the last noted-at time
    const page = sessionView.sources.find((source) => source.id === p1.id)!;
    expect(toPlainTimeString(page.startPlainDateTimeMs!)).toBe("14:05:00");
    expect(toPlainTimeString(page.endPlainDateTimeMs!)).toBe("14:23:00");
  });

  it("diary entry runs across two scan pages", () => {
    const { session, p1, p2 } = seed();
    // When: an entry starts at the bottom of page 1 and continues at the top of page 2
    const diaryEntry = createDiaryEntry(store, p1.id, { x: 0, y: 0.7, width: 1, height: 0.3 }).diaryEntry;
    addDiaryEntryFrame(store, diaryEntry.id, p2.id, { x: 0, y: 0, width: 1, height: 0.2 });
    patchDiaryEntry(store, diaryEntry.id, { notedAtPlainTimeString: "15:00" });
    // Then: it names both pages, and page 2 also lies on the axis
    const sessionView = getSessionView(store, session.id);
    expect(sessionView.diaryEntries[0]!.frames.map((frame) => frame.sourceId)).toEqual([p1.id, p2.id]);
    expect(sessionView.sources.find((source) => source.id === p2.id)!.startPlainDateTimeMs).not.toBeNull();
    // When: a frame is removed, one remains; if that is gone too, then the whole entry
    removeDiaryEntryFrame(store, diaryEntry.id, 1);
    expect(getSessionView(store, session.id).diaryEntries[0]!.frames).toHaveLength(1);
    removeDiaryEntryFrame(store, diaryEntry.id, 0);
    expect(getSessionView(store, session.id).diaryEntries).toHaveLength(0);
  });

  it("a further frame on a scan page the diary entry lies on comes before its continuation on the next one", () => {
    const { session, p1, p2 } = seed();
    // Given: an entry on the left half of page 1 that goes on at the top of page 2
    const diaryEntry = createDiaryEntry(store, p1.id, { x: 0.05, y: 0.6, width: 0.4, height: 0.4 }).diaryEntry;
    addDiaryEntryFrame(store, diaryEntry.id, p2.id, { x: 0, y: 0, width: 1, height: 0.2 });
    // When: a further frame is drawn for it on the right half of page 1
    addDiaryEntryFrame(store, diaryEntry.id, p1.id, { x: 0.55, y: 0.05, width: 0.4, height: 0.3 });
    // Then: it stands between the two, in reading order
    const frames = getSessionView(store, session.id).diaryEntries[0]!.frames;
    expect(frames.map((frame) => [frame.sourceId, frame.x])).toEqual([
      [p1.id, 0.05],
      [p1.id, 0.55],
      [p2.id, 0],
    ]);
    // And: a further frame that is too small is refused
    expect(() =>
      addDiaryEntryFrame(store, diaryEntry.id, p1.id, { x: 0.1, y: 0.1, width: 0.001, height: 0.3 }),
    ).toThrow("main/diary.diaryEntryFrameTooSmall");
  });

  it("double pages: first left, then right, with page labels from the notebook", () => {
    const { session, p1, p2 } = seed();
    // Given: top right was created before bottom left, plus an entry on the next double page
    const right = createDiaryEntry(store, p1.id, { x: 0.55, y: 0.05, width: 0.4, height: 0.3 }).diaryEntry;
    const left = createDiaryEntry(store, p1.id, { x: 0.05, y: 0.6, width: 0.4, height: 0.3 }).diaryEntry;
    const next = createDiaryEntry(store, p2.id, { x: 0.05, y: 0.1, width: 0.4, height: 0.3 }).diaryEntry;
    // When: the first scan is labelled as double page 11–12 and the numbering is counted on
    setScanPageNumbering(store, p1.id, [{ scanPageIndex: 0, ownDiaryPageLabel: "11–12", isScanSpread: null }]);
    continueScanPageNumbering(store, p1.id);
    // Then: left comes before right, each with the half of the double page it stands on
    const sessionView = getSessionView(store, session.id);
    expect(sessionView.diaryEntries.map((diaryEntry) => [diaryEntry.id, diaryEntry.frames[0]!.diaryPageLabel])).toEqual(
      [
        [left.id, "11"],
        [right.id, "12"],
        [next.id, "13"],
      ],
    );
    expect(sessionView.scanPages.map((scanPage) => [scanPage.sourceId, scanPage.diaryPageLabel])).toEqual([
      [p1.id, "11–12"],
      [p2.id, "13–14"],
    ]);
    // When: the label is removed, left still comes before right, without page labels
    setScanPageNumbering(store, p1.id, [{ scanPageIndex: 0, ownDiaryPageLabel: null, isScanSpread: true }]);
    expect(
      getSessionView(store, session.id).diaryEntries.map((diaryEntry) => [
        diaryEntry.id,
        diaryEntry.frames[0]!.diaryPageLabel,
      ]),
    ).toEqual([
      [left.id, null],
      [right.id, null],
      [next.id, "13"],
    ]);
  });

  it("diary page number by hand on the diary entry, also overriding the scan's numbering", () => {
    const { session, p1 } = seed();
    const diaryEntry = createDiaryEntry(store, p1.id, { x: 0.05, y: 0.1, width: 0.4, height: 0.3 }).diaryEntry;
    // Given: the scan is double page 11–12
    setScanPageNumbering(store, p1.id, [{ scanPageIndex: 0, ownDiaryPageLabel: "11–12", isScanSpread: null }]);
    // When: page 23 is entered on the entry, it applies
    setDiaryEntryFrameDiaryPageNumber(store, diaryEntry.id, 0, 23);
    let frame = getSessionView(store, session.id).diaryEntries[0]!.frames[0]!;
    expect(frame).toMatchObject({ diaryPageNumber: 23, diaryPageLabel: "23" });
    // When: it is deleted, the scan's numbering applies again
    setDiaryEntryFrameDiaryPageNumber(store, diaryEntry.id, 0, null);
    frame = getSessionView(store, session.id).diaryEntries[0]!.frames[0]!;
    expect(frame).toMatchObject({ diaryPageNumber: null, diaryPageLabel: "11" });
    expect(store.getDiaryEntry(diaryEntry.id).frames[0]).not.toHaveProperty("diaryPageNumber");
    // When: the frame does not exist, the app rejects it
    expect(() => setDiaryEntryFrameDiaryPageNumber(store, diaryEntry.id, 3, 1)).toThrow();
  });

  it("frames are clamped to the scan page, too small ones rejected", () => {
    const { p1 } = seed();
    // When: a frame extends beyond the page, it is clamped
    const diaryEntry = createDiaryEntry(store, p1.id, { x: 0.9, y: -0.2, width: 0.5, height: 0.5 }).diaryEntry;
    expect(diaryEntry.frames[0]).toMatchObject({ x: 0.9, y: 0, height: 0.5 });
    expect(diaryEntry.frames[0]!.width).toBeCloseTo(0.1);
    // When: it is too narrow, the app rejects it
    expect(() => createDiaryEntry(store, p1.id, { x: 0.5, y: 0.5, width: 0.001, height: 0.2 })).toThrow(
      "main/diary.diaryEntryFrameTooSmall",
    );
  });

  it("input is validated, deleting removes the diary entry", () => {
    const { session, p1 } = seed();
    const diaryEntry = createDiaryEntry(store, p1.id, { x: 0, y: 0, width: 1, height: 1 }).diaryEntry;
    // When: noted-at time or lookback are unreadable, the app rejects them
    expect(() => patchDiaryEntry(store, diaryEntry.id, { notedAtPlainTimeString: "später" })).toThrow();
    expect(() => patchDiaryEntry(store, diaryEntry.id, { lookbackMinutes: -3 })).toThrow();
    // When: the noted-at time is cleared and the entry deleted, it is gone
    patchDiaryEntry(store, diaryEntry.id, { notedAtPlainTimeString: "" });
    deleteDiaryEntry(store, diaryEntry.id);
    expect(getSessionView(store, session.id).diaryEntries).toHaveLength(0);
  });

  it("a new diary entry takes the entry mode of the most recently created one, except “Nur Scan”", () => {
    const { session, p1, p2 } = seed();
    // When: the first entry is created, then it is “Nur Scan”, because nobody has worked on one yet
    const firstDiaryEntry = createDiaryEntry(store, p1.id, { x: 0, y: 0, width: 1, height: 0.3 }).diaryEntry;
    expect(firstDiaryEntry.diaryEntryMode).toBe("scan");
    // When: it is switched to full text, the next one comes as full text
    patchDiaryEntry(store, firstDiaryEntry.id, { diaryEntryMode: "full" });
    const secondDiaryEntry = createDiaryEntry(store, p1.id, { x: 0, y: 0.4, width: 1, height: 0.3 }).diaryEntry;
    expect(secondDiaryEntry.diaryEntryMode).toBe("full");
    // When: the second one is switched to “Nur Scan” (scan only)
    patchDiaryEntry(store, secondDiaryEntry.id, { diaryEntryMode: "scan" });
    // When: one is created on the next page, the last typed-up one counts, not the scan
    expect(createDiaryEntry(store, p2.id, { x: 0, y: 0, width: 1, height: 0.3 }).diaryEntry.diaryEntryMode).toBe(
      "full",
    );
    // When: one is created in another session, then “Nur Scan” again
    const other = store.addSession({ title: "Zweiter Tag", date: "2026-09-15", place: "", extra: {} });
    const dev = store.addDevice({ sessionId: other.id, label: "Tagebuch" });
    const p3 = store.addSource({
      ...store.getSource(p1.id),
      id: undefined,
      sessionId: other.id,
      deviceId: dev.id,
      sha256: "3".padStart(64, "0"),
    });
    expect(createDiaryEntry(store, p3.id, { x: 0, y: 0, width: 1, height: 0.3 }).diaryEntry.diaryEntryMode).toBe(
      "scan",
    );
    // When: one without a scan is created there, then full text
    expect(createDiaryEntryWithoutScan(store, other.id).diaryEntryMode).toBe("full");
    expect(getSessionView(store, session.id).diaryEntries).toHaveLength(3);
  });

  it("move and resize frames, scan page and diary page number stay", () => {
    const { p1, p2 } = seed();
    const diaryEntry = createDiaryEntry(store, p1.id, { x: 0.1, y: 0.1, width: 0.5, height: 0.2 }).diaryEntry;
    // Given: an entry across two pages, the second frame has page 7
    addDiaryEntryFrame(store, diaryEntry.id, p2.id, { x: 0, y: 0, width: 1, height: 0.5 });
    setDiaryEntryFrameDiaryPageNumber(store, diaryEntry.id, 1, 7);
    // When: the second frame is moved and enlarged
    moveDiaryEntryFrame(store, diaryEntry.id, 1, { x: 0.2, y: 0.3, width: 0.6, height: 0.4 });
    // Then: page and page number stay, the first frame is unchanged
    const [first, second] = store.getDiaryEntry(diaryEntry.id).frames;
    expect(first).toMatchObject({ sourceId: p1.id, x: 0.1, y: 0.1, width: 0.5, height: 0.2 });
    expect(second).toMatchObject({
      sourceId: p2.id,
      scanPageIndex: 0,
      x: 0.2,
      y: 0.3,
      width: 0.6,
      height: 0.4,
      diaryPageNumber: 7,
    });
    // When: moved beyond the edge, it is clamped; too small or wrong frame is rejected
    moveDiaryEntryFrame(store, diaryEntry.id, 0, { x: 0.8, y: 0.9, width: 0.5, height: 0.5 });
    expect(store.getDiaryEntry(diaryEntry.id).frames[0]).toMatchObject({ x: 0.8, y: 0.9 });
    expect(store.getDiaryEntry(diaryEntry.id).frames[0]!.width).toBeCloseTo(0.2);
    expect(store.getDiaryEntry(diaryEntry.id).frames[0]!.height).toBeCloseTo(0.1);
    expect(() => moveDiaryEntryFrame(store, diaryEntry.id, 0, { x: 0, y: 0, width: 0.001, height: 0.5 })).toThrow(
      "main/diary.diaryEntryFrameTooSmall",
    );
    expect(() => moveDiaryEntryFrame(store, diaryEntry.id, 5, { x: 0, y: 0, width: 0.5, height: 0.5 })).toThrow(
      "main/diary.diaryEntryFrameNotFound",
    );
  });
});

describe("Whether a diary entry counts as typed up", () => {
  /** A new entry with a frame, form “scan”, and whether the view then says it is typed up. */
  function seedUntouchedDiaryEntry() {
    const { session, p1 } = seed();
    const { id } = createDiaryEntry(store, p1.id, { x: 0.1, y: 0.1, width: 0.8, height: 0.3 }).diaryEntry;
    const isTranscribed = () =>
      getSessionView(store, session.id).diaryEntries.find((entry) => entry.id === id)!.isTranscribed;
    return { session, id, isTranscribed };
  }

  it.each`
    action                                           | patch                                               | expected
    ${"noting its time"}                             | ${{ notedAtPlainTimeString: "10:12" }}              | ${false}
    ${"choosing “Nur Scan”"}                         | ${{ diaryEntryMode: "scan" }}                       | ${true}
    ${"choosing “Volltext” without text"}            | ${{ diaryEntryMode: "full" }}                       | ${false}
    ${"saving only whitespace"}                      | ${{ diaryEntryMode: "full", fullText: " \n" }}      | ${false}
    ${"saving text of the chosen entry mode"}        | ${{ diaryEntryMode: "full", fullText: "Ankunft" }}  | ${true}
    ${"saving text of the entry mode not chosen"}    | ${{ diaryEntryMode: "full", shortText: "Ankunft" }} | ${false}
    ${"saving text without choosing its entry mode"} | ${{ fullText: "Ankunft" }}                          | ${false}
  `("is $expected after $action", ({ patch, expected }) => {
    const { id, isTranscribed } = seedUntouchedDiaryEntry();
    expect(isTranscribed()).toBe(false);
    patchDiaryEntry(store, id, patch);
    expect(isTranscribed()).toBe(expected);
  });

  it("stays when the text is emptied, until it is taken back", () => {
    const { id, isTranscribed } = seedUntouchedDiaryEntry();
    patchDiaryEntry(store, id, { diaryEntryMode: "short", shortText: "Ankunft" });
    patchDiaryEntry(store, id, { shortText: "" });
    expect(isTranscribed()).toBe(true);
    setDiaryEntryTranscribed(store, id, false);
    expect(isTranscribed()).toBe(false);
  });

  it("is taken back by changing to an entry mode without text, and comes back with an entry mode that has one", () => {
    const { id, isTranscribed } = seedUntouchedDiaryEntry();
    // Given: “Nur Scan” was chosen
    patchDiaryEntry(store, id, { diaryEntryMode: "scan" });
    // When: “Volltext” is chosen while it is empty
    patchDiaryEntry(store, id, { diaryEntryMode: "full" });
    // Then: the entry waits again
    expect(isTranscribed()).toBe(false);
    // When: a short form is typed, then “Volltext” and “Kurzform” chosen in turn
    patchDiaryEntry(store, id, { diaryEntryMode: "short", shortText: "Ankunft" });
    patchDiaryEntry(store, id, { diaryEntryMode: "full" });
    expect(isTranscribed()).toBe(false);
    patchDiaryEntry(store, id, { diaryEntryMode: "short" });
    expect(isTranscribed()).toBe(true);
    // And: the title alone decides nothing
    patchDiaryEntry(store, id, { title: "Ankunft am Tor" });
    expect(isTranscribed()).toBe(true);
  });

  it("is undone together with the text that set it", () => {
    const { id, isTranscribed } = seedUntouchedDiaryEntry();
    store.history.record("Tagebucheintrag geändert", () => patchDiaryEntry(store, id, { diaryEntryMode: "scan" }));
    expect(isTranscribed()).toBe(true);
    store.history.undo();
    expect(isTranscribed()).toBe(false);
  });

  it("holds from the start for a context written without a scan", () => {
    const { session } = seed();
    const diaryEntryId = createContextText(store, session.id, { title: "Lageplan", text: "" });
    expect(store.getDiaryEntry(diaryEntryId).isTranscribed).toBe(true);
  });
});

/** Made-up session with two diary pages. */
function seed() {
  const session = store.addSession({ title: "Testmarkt", date: "2026-09-14", place: "", extra: {} });
  const dev = store.addDevice({ sessionId: session.id, label: "Tagebuch" });
  const base = {
    sessionId: session.id,
    deviceId: dev.id,
    sourceKind: "diary" as const,
    originalPath: "/x",
    sizeBytes: 1,
    metadata: {},
    durationMs: null,
  };
  const p1 = store.addSource({ ...base, fileName: "S01.jpg", sha256: "1".padStart(64, "0") });
  const p2 = store.addSource({ ...base, fileName: "S02.jpg", sha256: "2".padStart(64, "0") });
  return { session, p1, p2 };
}
