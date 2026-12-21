/**
 * Kinds of diary entries (= „Art des Eintrags“), margin notes, entries without a scan and the question whether an entry
 * goes on (`apps/desktop/src/main/diary.ts`, `margin-notes.ts`, `view-diary.ts`), checked against the main process
 * with a project file in a throwaway folder.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { contextKey, ProjectStore } from "@feldspur/core";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { setContext } from "../src/main/context.ts";
import {
  addDiaryEntryFrame,
  confirmEntryEnd,
  createEntry,
  createEntryWithoutScan,
  deleteEntry,
  patchEntry,
  setEntryKind,
} from "../src/main/diary.ts";
import { getSessionView } from "../src/main/view.ts";

let dir: string;
let store: ProjectStore;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "feldspur-diary-kinds-"));
  store = ProjectStore.create(join(dir, "t.feldspur"), { name: "Test" });
});
afterEach(() => {
  store.close();
  rmSync(dir, { recursive: true, force: true });
});

/** Made-up session with two diary scans, one image each. */
function seed() {
  const session = store.addSession({ title: "Testmarkt", date: "2026-09-14", place: "", extra: {} });
  const device = store.addDevice({ sessionId: session.id, label: "Tagebuch" });
  const base = {
    sessionId: session.id,
    deviceId: device.id,
    kind: "diary" as const,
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
const getEntryView = (sessionId: string, entryId: string) =>
  getSessionView(store, sessionId).diaryEntries.find((diaryEntry) => diaryEntry.id === entryId)!;

describe("Margin notes", () => {
  /** An entry with a time at the top of page 1 and, below it, one without, which becomes its margin note. */
  function seedEntryWithMarginNote() {
    const { session, p1, p2 } = seed();
    const timedEntry = createEntry(store, p1.id, { x: 0.1, y: 0.1, width: 0.6, height: 0.2 }).entry;
    patchEntry(store, timedEntry.id, { notedAtPlainTimeString: "10:30" });
    const marginNote = createEntry(store, p1.id, { x: 0.75, y: 0.12, width: 0.2, height: 0.1 }).entry;
    setEntryKind(store, marginNote.id, "marginNote");
    return { session, p1, p2, timedEntry, marginNote };
  }

  it("a margin note belongs to the nearest entry with a time and has no time of its own", () => {
    const { session, timedEntry, marginNote } = seedEntryWithMarginNote();
    // Then: the note hangs on the entry, has no place on the axis and is no context item
    expect(getEntryView(session.id, marginNote.id)).toMatchObject({
      kind: "marginNote",
      marginNoteOfEntryId: timedEntry.id,
      notedAtPlainTimeString: null,
      lookbackRange: null,
      contextPosition: null,
    });
    expect(getEntryView(session.id, timedEntry.id).marginNoteIds).toEqual([marginNote.id]);
    // When: a time is typed for the margin note, the app rejects it
    expect(() => patchEntry(store, marginNote.id, { notedAtPlainTimeString: "10:31" })).toThrow(
      "main/diary.marginNoteHasNoTime",
    );
  });

  it("deleting the entry makes its margin notes entries with a time again, still without one", () => {
    const { session, timedEntry, marginNote } = seedEntryWithMarginNote();
    // When
    deleteEntry(store, timedEntry.id);
    // Then
    expect(getEntryView(session.id, marginNote.id)).toMatchObject({
      kind: "timed",
      marginNoteOfEntryId: null,
      notedAtPlainTimeString: null,
    });
  });

  it.each`
    newKind
    ${"context"}
    ${"marginNote"}
  `("an entry that becomes $newKind lets go of its margin notes", ({ newKind }) => {
    // Given: a second entry with a time, on the next page, for the first one to belong to as a margin note
    const { session, p2, timedEntry, marginNote } = seedEntryWithMarginNote();
    const nextEntry = createEntry(store, p2.id, { x: 0.1, y: 0.1, width: 0.6, height: 0.2 }).entry;
    patchEntry(store, nextEntry.id, { notedAtPlainTimeString: "10:50" });
    // When
    setEntryKind(store, timedEntry.id, newKind, newKind === "marginNote" ? nextEntry.id : undefined);
    // Then
    expect(getEntryView(session.id, timedEntry.id).kind).toBe(newKind);
    expect(getEntryView(session.id, marginNote.id)).toMatchObject({ kind: "timed", marginNoteOfEntryId: null });
  });

  it("an entry made context in the context list lets go of its margin notes, too", () => {
    const { session, timedEntry, marginNote } = seedEntryWithMarginNote();
    // When
    setContext(store, contextKey.entry(timedEntry.id), true);
    // Then
    expect(getEntryView(session.id, timedEntry.id).kind).toBe("context");
    expect(getEntryView(session.id, marginNote.id).kind).toBe("timed");
  });

  it("a margin note becomes an entry with a time again", () => {
    const { session, marginNote } = seedEntryWithMarginNote();
    // When
    setEntryKind(store, marginNote.id, "timed");
    // Then
    expect(getEntryView(session.id, marginNote.id)).toMatchObject({ kind: "timed", marginNoteOfEntryId: null });
  });

  it("a margin note before every entry with a time belongs to the next one", () => {
    // Given: an entry on page 1 without a time, and the only entry with a time on page 2
    const { session, p1, p2 } = seed();
    const firstEntry = createEntry(store, p1.id, { x: 0.1, y: 0.1, width: 0.6, height: 0.2 }).entry;
    const timedEntry = createEntry(store, p2.id, { x: 0.1, y: 0.1, width: 0.6, height: 0.2 }).entry;
    patchEntry(store, timedEntry.id, { notedAtPlainTimeString: "10:50" });
    // When
    setEntryKind(store, firstEntry.id, "marginNote");
    // Then
    expect(getEntryView(session.id, firstEntry.id)).toMatchObject({
      kind: "marginNote",
      marginNoteOfEntryId: timedEntry.id,
    });
  });

  it("without an entry with a time, or with a wrong one named, there is nothing to belong to", () => {
    // Given: a single entry and a context entry
    const { p1 } = seed();
    const entry = createEntry(store, p1.id, { x: 0.1, y: 0.1, width: 0.6, height: 0.2 }).entry;
    const contextEntry = createEntry(store, p1.id, { x: 0.1, y: 0.5, width: 0.6, height: 0.2 }).entry;
    setEntryKind(store, contextEntry.id, "context");
    // Then
    expect(() => setEntryKind(store, entry.id, "marginNote")).toThrow("main/diary.marginNoteNeedsEntry");
    expect(() => setEntryKind(store, entry.id, "marginNote", entry.id)).toThrow("main/diary.marginNoteHostInvalid");
    expect(() => setEntryKind(store, entry.id, "marginNote", contextEntry.id)).toThrow(
      "main/diary.marginNoteHostInvalid",
    );
  });
});

describe("Entries without a scan", () => {
  it("an entry without a scan has no frame, is labelled by its number and lies on the axis by its time", () => {
    const { session } = seed();
    // When
    const entry = createEntryWithoutScan(store, session.id);
    patchEntry(store, entry.id, { notedAtPlainTimeString: "11:00", shortText: "Nachgetragen" });
    // Then
    expect(getEntryView(session.id, entry.id)).toMatchObject({
      kind: "timed",
      frames: [],
      label: "T · 1",
      notedAtPlainTimeString: "11:00",
      lookbackRange: expect.objectContaining({ endPlainDateTimeMs: expect.any(Number) }),
    });
  });
});

describe("Whether an entry goes on", () => {
  it("asks for a frame that reaches the bottom edge, until the entry goes on or is said to end", () => {
    // Given: an entry whose frame reaches the bottom of the first scan
    const { session, p1, p2 } = seed();
    const entry = createEntry(store, p1.id, { x: 0, y: 0.7, width: 1, height: 0.3 }).entry;
    // Then: it asks whether the entry goes on on the next scan
    expect(getEntryView(session.id, entry.id).continuation).toEqual({
      nextSourceId: p2.id,
      nextScanPageIndex: 0,
      nextDiaryPageLabel: null,
    });
    // When: it is said to end here, then the question is gone; taken back, it is there again
    confirmEntryEnd(store, entry.id, true);
    expect(getEntryView(session.id, entry.id)).toMatchObject({ isEndConfirmed: true, continuation: null });
    confirmEntryEnd(store, entry.id, false);
    expect(getEntryView(session.id, entry.id).continuation).not.toBeNull();
    // When: a frame on the next scan continues the entry, then the question is gone
    addDiaryEntryFrame(store, entry.id, p2.id, { x: 0, y: 0, width: 1, height: 0.2 });
    expect(getEntryView(session.id, entry.id).continuation).toBeNull();
  });

  it("asks to go on on the scan that follows in the list, T-100 after T-99", () => {
    // Given: the scans are called T-99 and T-100, and an entry reaches the bottom of T-99
    const { session, p1, p2 } = seed();
    store.updateSource(p1.id, { label: "T-99" });
    store.updateSource(p2.id, { label: "T-100" });
    const entry = createEntry(store, p1.id, { x: 0, y: 0.7, width: 1, height: 0.3 }).entry;
    // Then: it goes on on T-100
    expect(getEntryView(session.id, entry.id).continuation).toMatchObject({ nextSourceId: p2.id });
  });

  it("does not ask for a frame above the bottom edge or on the last scan", () => {
    const { session, p1, p2 } = seed();
    const upperEntry = createEntry(store, p1.id, { x: 0, y: 0.1, width: 1, height: 0.3 }).entry;
    const lastEntry = createEntry(store, p2.id, { x: 0, y: 0.7, width: 1, height: 0.3 }).entry;
    expect(getEntryView(session.id, upperEntry.id).continuation).toBeNull();
    expect(getEntryView(session.id, lastEntry.id).continuation).toBeNull();
  });
});
