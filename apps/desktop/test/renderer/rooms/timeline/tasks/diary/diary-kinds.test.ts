/**
 * Kinds of diary entries (= „Art des Eintrags“), margin notes, entries without a scan and the question whether an entry
 * goes on (`apps/desktop/src/main/diary/diary.ts`, `margin-notes.ts`, `view-diary.ts`), checked against the main process
 * with a project file in a throwaway folder.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { contextKey, ProjectStore } from "@feldspur/core";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import {
  addDiaryEntryFrame,
  confirmDiaryEntryEnd,
  createDiaryEntry,
  createDiaryEntryWithoutScan,
  deleteDiaryEntry,
  patchDiaryEntry,
  setDiaryEntryKind,
} from "../../../../../../src/main/diary/diary.ts";
import { getSessionView } from "../../../../../../src/main/view/view.ts";
import { setContext, setDiaryEntryRefs } from "../../../../../../src/main/context/context.ts";

let folder: string;
let store: ProjectStore;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "feldspur-diary-kinds-"));
  store = ProjectStore.create(join(folder, "t.feldspur"), { projectName: "Test" });
});
afterEach(() => {
  store.close();
  rmSync(folder, { recursive: true, force: true });
});

describe("Margin notes", () => {
  /** An entry with a time at the top of page 1 and, below it, one without, which becomes its margin note. */
  function seedDiaryEntryWithMarginNote() {
    const { session, p1, p2 } = seed();
    const timedDiaryEntry = createDiaryEntry(store, p1.id, { x: 0.1, y: 0.1, width: 0.6, height: 0.2 }).diaryEntry;
    patchDiaryEntry(store, timedDiaryEntry.id, { notedAtPlainTimeString: "10:30" });
    const marginNote = createDiaryEntry(store, p1.id, { x: 0.75, y: 0.12, width: 0.2, height: 0.1 }).diaryEntry;
    setDiaryEntryKind(store, marginNote.id, "marginNote");
    return { session, p1, p2, timedDiaryEntry, marginNote };
  }

  it("a margin note belongs to the nearest diary entry with a time and has no time of its own", () => {
    const { session, timedDiaryEntry, marginNote } = seedDiaryEntryWithMarginNote();
    // Then: the note hangs on the entry, has no place on the axis and is no context item
    expect(getDiaryEntryView(session.id, marginNote.id)).toMatchObject({
      diaryEntryKind: "marginNote",
      marginNoteOfDiaryEntryId: timedDiaryEntry.id,
      notedAtPlainTimeString: null,
      lookbackRange: null,
      contextPosition: null,
    });
    expect(getDiaryEntryView(session.id, timedDiaryEntry.id).marginNoteIds).toEqual([marginNote.id]);
    // When: a time is typed for the margin note, the app rejects it
    expect(() => patchDiaryEntry(store, marginNote.id, { notedAtPlainTimeString: "10:31" })).toThrow(
      "main/diary.marginNoteHasNoTime",
    );
  });

  it("deleting the diary entry makes its margin notes diary entries with a time again, still without one", () => {
    const { session, timedDiaryEntry, marginNote } = seedDiaryEntryWithMarginNote();
    // When
    deleteDiaryEntry(store, timedDiaryEntry.id);
    // Then
    expect(getDiaryEntryView(session.id, marginNote.id)).toMatchObject({
      diaryEntryKind: "timed",
      marginNoteOfDiaryEntryId: null,
      notedAtPlainTimeString: null,
    });
  });

  it.each`
    newKind
    ${"context"}
    ${"marginNote"}
  `("a diary entry that becomes $newKind lets go of its margin notes", ({ newKind }) => {
    // Given: a second entry with a time, on the next page, for the first one to belong to as a margin note
    const { session, p2, timedDiaryEntry, marginNote } = seedDiaryEntryWithMarginNote();
    const nextDiaryEntry = createDiaryEntry(store, p2.id, { x: 0.1, y: 0.1, width: 0.6, height: 0.2 }).diaryEntry;
    patchDiaryEntry(store, nextDiaryEntry.id, { notedAtPlainTimeString: "10:50" });
    // When
    setDiaryEntryKind(store, timedDiaryEntry.id, newKind, newKind === "marginNote" ? nextDiaryEntry.id : undefined);
    // Then
    expect(getDiaryEntryView(session.id, timedDiaryEntry.id).diaryEntryKind).toBe(newKind);
    expect(getDiaryEntryView(session.id, marginNote.id)).toMatchObject({
      diaryEntryKind: "timed",
      marginNoteOfDiaryEntryId: null,
    });
  });

  it("a diary entry made context in the context list lets go of its margin notes, too", () => {
    const { session, timedDiaryEntry, marginNote } = seedDiaryEntryWithMarginNote();
    // When
    setContext(store, contextKey.diaryEntry(timedDiaryEntry.id), true);
    // Then
    expect(getDiaryEntryView(session.id, timedDiaryEntry.id).diaryEntryKind).toBe("context");
    expect(getDiaryEntryView(session.id, marginNote.id).diaryEntryKind).toBe("timed");
  });

  it("a margin note becomes a diary entry with a time again", () => {
    const { session, marginNote } = seedDiaryEntryWithMarginNote();
    // When
    setDiaryEntryKind(store, marginNote.id, "timed");
    // Then
    expect(getDiaryEntryView(session.id, marginNote.id)).toMatchObject({
      diaryEntryKind: "timed",
      marginNoteOfDiaryEntryId: null,
    });
  });

  it("a margin note before every diary entry with a time belongs to the next one", () => {
    // Given: an entry on page 1 without a time, and the only entry with a time on page 2
    const { session, p1, p2 } = seed();
    const firstDiaryEntry = createDiaryEntry(store, p1.id, { x: 0.1, y: 0.1, width: 0.6, height: 0.2 }).diaryEntry;
    const timedDiaryEntry = createDiaryEntry(store, p2.id, { x: 0.1, y: 0.1, width: 0.6, height: 0.2 }).diaryEntry;
    patchDiaryEntry(store, timedDiaryEntry.id, { notedAtPlainTimeString: "10:50" });
    // When
    setDiaryEntryKind(store, firstDiaryEntry.id, "marginNote");
    // Then
    expect(getDiaryEntryView(session.id, firstDiaryEntry.id)).toMatchObject({
      diaryEntryKind: "marginNote",
      marginNoteOfDiaryEntryId: timedDiaryEntry.id,
    });
  });

  it("without a diary entry with a time, or with a wrong one named, there is nothing to belong to", () => {
    // Given: a single entry and a context entry
    const { p1 } = seed();
    const diaryEntry = createDiaryEntry(store, p1.id, { x: 0.1, y: 0.1, width: 0.6, height: 0.2 }).diaryEntry;
    const contextDiaryEntry = createDiaryEntry(store, p1.id, { x: 0.1, y: 0.5, width: 0.6, height: 0.2 }).diaryEntry;
    setDiaryEntryKind(store, contextDiaryEntry.id, "context");
    // Then
    expect(() => setDiaryEntryKind(store, diaryEntry.id, "marginNote")).toThrow("main/diary.marginNoteNeedsDiaryEntry");
    expect(() => setDiaryEntryKind(store, diaryEntry.id, "marginNote", diaryEntry.id)).toThrow(
      "main/diary.marginNoteHostInvalid",
    );
    expect(() => setDiaryEntryKind(store, diaryEntry.id, "marginNote", contextDiaryEntry.id)).toThrow(
      "main/diary.marginNoteHostInvalid",
    );
  });
});

describe("Label of a diary entry", () => {
  it("counts the entries of each scan from 1, in reading order and without context", () => {
    const { session, p1, p2 } = seed();
    const frameBase = { x: 0.1, width: 0.8, height: 0.1 };
    // Given: on the first scan an entry below a context text, on the second two entries, created bottom first
    const contextDiaryEntry = createDiaryEntry(store, p1.id, { ...frameBase, y: 0.1 }).diaryEntry;
    setDiaryEntryKind(store, contextDiaryEntry.id, "context");
    const onFirstScan = createDiaryEntry(store, p1.id, { ...frameBase, y: 0.5 }).diaryEntry;
    const lowerOnSecondScan = createDiaryEntry(store, p2.id, { ...frameBase, y: 0.6 }).diaryEntry;
    const upperOnSecondScan = createDiaryEntry(store, p2.id, { ...frameBase, y: 0.2 }).diaryEntry;
    // When, Then
    const scanLabel = (sourceId: string) => store.getSource(sourceId).label;
    expect(getDiaryEntryView(session.id, onFirstScan.id).label).toBe(`${scanLabel(p1.id)} · 1`);
    expect(getDiaryEntryView(session.id, upperOnSecondScan.id).label).toBe(`${scanLabel(p2.id)} · 1`);
    expect(getDiaryEntryView(session.id, lowerOnSecondScan.id).label).toBe(`${scanLabel(p2.id)} · 2`);
    expect(getDiaryEntryView(session.id, contextDiaryEntry.id).label).toMatch(/^K /);
  });
});

describe("Entries a context item is mentioned in", () => {
  it("carry the same short label as the entry itself, also behind an entry of another scan", () => {
    // Given: an entry on each of two scans, the second one with a time and a reference to a context text
    const { session, p1, p2 } = seed();
    const frame = { x: 0.1, y: 0.4, width: 0.8, height: 0.1 };
    createDiaryEntry(store, p1.id, frame);
    const contextDiaryEntry = createDiaryEntry(store, p1.id, { ...frame, y: 0.7 }).diaryEntry;
    setDiaryEntryKind(store, contextDiaryEntry.id, "context");
    const mentioning = createDiaryEntry(store, p2.id, frame).diaryEntry;
    patchDiaryEntry(store, mentioning.id, { notedAtPlainTimeString: "11:00" });
    setDiaryEntryRefs(store, mentioning.id, [contextKey.diaryEntry(contextDiaryEntry.id)]);
    // When, Then
    const { context } = getSessionView(store, session.id);
    expect(context[0]!.mentionedBy).toMatchObject([
      { diaryEntryId: mentioning.id, diaryEntryLabel: getDiaryEntryView(session.id, mentioning.id).label },
    ]);
    expect(context[0]!.mentionedBy[0]!.diaryEntryLabel).toMatch(/ · 1$/);
  });
});

describe("Diary entries without a scan", () => {
  it("a diary entry without a scan has no frame, is labelled by its number and lies on the axis by its time", () => {
    const { session } = seed();
    // When
    const diaryEntry = createDiaryEntryWithoutScan(store, session.id);
    patchDiaryEntry(store, diaryEntry.id, { notedAtPlainTimeString: "11:00", shortText: "Nachgetragen" });
    // Then
    expect(getDiaryEntryView(session.id, diaryEntry.id)).toMatchObject({
      diaryEntryKind: "timed",
      frames: [],
      label: "T · 1",
      notedAtPlainTimeString: "11:00",
      lookbackRange: expect.objectContaining({ endPlainDateTimeMs: expect.any(Number) }),
    });
  });
});

describe("Whether a diary entry goes on", () => {
  it("asks for a frame that reaches the bottom edge, until the diary entry goes on or is said to end", () => {
    // Given: an entry whose frame reaches the bottom of the first scan
    const { session, p1, p2 } = seed();
    const diaryEntry = createDiaryEntry(store, p1.id, { x: 0, y: 0.7, width: 1, height: 0.3 }).diaryEntry;
    // Then: it asks whether the entry goes on on the next scan
    expect(getDiaryEntryView(session.id, diaryEntry.id).continuation).toEqual({
      nextSourceId: p2.id,
      nextScanPageIndex: 0,
      nextDiaryPageLabel: null,
    });
    // When: it is said to end here, then the question is gone; taken back, it is there again
    confirmDiaryEntryEnd(store, diaryEntry.id, true);
    expect(getDiaryEntryView(session.id, diaryEntry.id)).toMatchObject({ isEndConfirmed: true, continuation: null });
    confirmDiaryEntryEnd(store, diaryEntry.id, false);
    expect(getDiaryEntryView(session.id, diaryEntry.id).continuation).not.toBeNull();
    // When: a frame on the next scan continues the entry, then the question is gone
    addDiaryEntryFrame(store, diaryEntry.id, p2.id, { x: 0, y: 0, width: 1, height: 0.2 });
    expect(getDiaryEntryView(session.id, diaryEntry.id).continuation).toBeNull();
  });

  it("asks to go on on the scan that follows in the list, T-100 after T-99", () => {
    // Given: the scans are called T-99 and T-100, and an entry reaches the bottom of T-99
    const { session, p1, p2 } = seed();
    store.updateSource(p1.id, { label: "T-99" });
    store.updateSource(p2.id, { label: "T-100" });
    const diaryEntry = createDiaryEntry(store, p1.id, { x: 0, y: 0.7, width: 1, height: 0.3 }).diaryEntry;
    // Then: it goes on on T-100
    expect(getDiaryEntryView(session.id, diaryEntry.id).continuation).toMatchObject({ nextSourceId: p2.id });
  });

  it("does not ask for a frame above the bottom edge or on the last scan", () => {
    const { session, p1, p2 } = seed();
    const upperDiaryEntry = createDiaryEntry(store, p1.id, { x: 0, y: 0.1, width: 1, height: 0.3 }).diaryEntry;
    const lastDiaryEntry = createDiaryEntry(store, p2.id, { x: 0, y: 0.7, width: 1, height: 0.3 }).diaryEntry;
    expect(getDiaryEntryView(session.id, upperDiaryEntry.id).continuation).toBeNull();
    expect(getDiaryEntryView(session.id, lastDiaryEntry.id).continuation).toBeNull();
  });
});

/** Made-up session with two diary scans, one image each. */
function seed() {
  const session = store.addSession({ title: "Testmarkt", date: "2026-09-14", place: "", extra: {} });
  const device = store.addDevice({ sessionId: session.id, label: "Tagebuch" });
  const base = {
    sessionId: session.id,
    deviceId: device.id,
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

/** The entry's view, by id. */
function getDiaryEntryView(sessionId: string, diaryEntryId: string) {
  return getSessionView(store, sessionId).diaryEntries.find((diaryEntry) => diaryEntry.id === diaryEntryId)!;
}
