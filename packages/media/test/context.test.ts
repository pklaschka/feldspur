/**
 * Context items (issue #108) in the session transcript, in document variables, companion log and fingerprint
 * of the export (`packages/media/src/session-transcript/context.ts`, `session-transcript.ts`, `export.ts`, `export-state.ts`).
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore, type ExportSettings } from "@feldspur/core";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { formatCompanionLogCsv } from "../src/export/documents/companion-log.ts";
import { getDocumentVariables } from "../src/export/documents/document-variables.ts";
import { createSessionTranscript } from "../src/session-transcript/session-transcript.ts";
import { formatEntryText } from "../src/session-transcript/session-transcript-model.shared.ts";
import { getExportFingerprint } from "../src/export/last-export/export-state.ts";

const SETTINGS: ExportSettings = {
  video: false,
  resolve: false,
  mixAudio: true,
  realtime: true,
  deviceTracks: false,
  viewer: false,
  readme: false,
  changeLog: false,
  manifest: false,
  roCrate: false,
  originals: false,
  videoHeight: 720,
  videoFps: 25,
  videoQuality: "balanced",
};

describe("Context in the session transcript (issue #108)", () => {
  let folder: string;
  let store: ProjectStore;
  let sessionId: string;
  let ids: { audio: string; photo: string; page: string; note: string; d1: string };

  // Given: recorder from 10:15, a photo from 9:41, a diary page with a map as context (on the evening before)
  // and a dated entry at 10:24, plus a text file
  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-context-"));
    store = ProjectStore.open(":memory:");
    sessionId = store.addSession({ title: "Testmarkt", date: "2026-09-14" }).id;
    const person = store.addPerson({ name: "Testperson A" });
    const recorder = store.addDevice({ sessionId, label: "Rekorder", isReference: true, offsetBasis: "reference" });
    const handy = store.addDevice({ sessionId, label: "Handy", personId: person.id });
    const diary = store.addDevice({ sessionId, label: "Tagebuch", personId: person.id });
    const fakeSha256 = (seedNumber: number) => String(seedNumber).repeat(64).slice(0, 64);
    const addTestSource = (
      sourceKind: "audio" | "photo" | "diary" | "note",
      deviceId: string,
      fileName: string,
      seedNumber: number,
      durationMs: number | null = null,
    ) =>
      store.addSource({
        sessionId,
        deviceId,
        sourceKind,
        originalPath: join(folder, fileName),
        fileName,
        sizeBytes: 1,
        sha256: fakeSha256(seedNumber),
        durationMs,
      }).id;
    const audio = addTestSource("audio", recorder.id, "ZOOM0001.m4a", 1, 30 * 60_000);
    const photo = addTestSource("photo", handy.id, "IMG_0007.jpg", 2);
    const page = addTestSource("diary", diary.id, "Tagebuch_S03.jpg", 3);
    writeFileSync(join(folder, "zusammenfassung.txt"), "Zwischenstand\r\nerste Runde");
    const note = addTestSource("note", diary.id, "zusammenfassung.txt", 4);
    store.addEvidence({
      sourceId: audio,
      evidenceKind: "metadata",
      clock: "device",
      plainDateTimeMs: getPlainDateTimeMsAt(10, 15),
      uncertaintyMs: 1000,
      detail: "Metadaten",
    });
    store.addEvidence({
      sourceId: photo,
      evidenceKind: "metadata",
      clock: "device",
      plainDateTimeMs: getPlainDateTimeMsAt(9, 41, 12),
      uncertaintyMs: 1000,
      detail: "EXIF",
    });
    store.addDiaryEntry({
      sessionId,
      frames: [{ sourceId: page, scanPageIndex: 0, x: 0, y: 0, width: 1, height: 0.4 }],
      notedAtPlainDateTimeMs: null,
      diaryEntryMode: "short",
      shortText: "Standplan",
      role: "context",
      title: "Karte 2: Standplan",
      contextMade: "am Vorabend",
      contextOrder: 1,
    });
    const d1 = store.addDiaryEntry({
      sessionId,
      frames: [{ sourceId: page, scanPageIndex: 0, x: 0, y: 0.5, width: 1, height: 0.5 }],
      notedAtPlainDateTimeMs: getPlainDateTimeMsAt(10, 24),
      diaryEntryMode: "short",
      shortText: "Streit am Käsestand",
    }).id;
    ids = { audio, photo, page, note, d1 };
  });
  afterEach(() => {
    store.close();
    rmSync(folder, { recursive: true, force: true });
  });

  const mapKey = () =>
    `entry:${store.listDiaryEntries(sessionId).find((diaryEntry) => diaryEntry.role === "context")!.id}`;

  it("context is at the front, without position in the video; references hang on the dated diary entry", () => {
    // When: the dated entry refers to the map
    store.updateDiaryEntry(ids.d1, { contextRefs: [mapKey()] });
    const sessionTranscript = createSessionTranscript(store, sessionId);
    // Then: the map is at the front in the context, and the entry names it in its line
    expect(sessionTranscript.context).toHaveLength(1);
    expect(sessionTranscript.context[0]).toMatchObject({
      head: "Kontext · Karte 2: Standplan",
      details: " · Tagebuch T-01 (Testperson A) · entstanden: am Vorabend · erwähnt um 10:24",
      body: "Kurzform: Standplan",
    });
    expect(sessionTranscript.entries.some((entry) => formatEntryText(entry).includes("Karte 2"))).toBe(true);
    const diaryEntry = sessionTranscript.entries.find((entry) => entry.kind === "diary")!;
    expect(diaryEntry.body).toBe("Kurzform: Streit am Käsestand → Kontext: Karte 2: Standplan");
    expect(sessionTranscript.header.contextCount).toBe(1);
  });

  it("photo and text file as context: photo with image, text file with content; sources in the head", () => {
    // When: photo and text file become context too
    store.updateSource(ids.photo, { role: "context", contextOrder: 2 });
    store.updateSource(ids.note, { role: "context", contextOrder: 3, title: "Zwischenstand" });
    const sessionTranscript = createSessionTranscript(store, sessionId);
    // Then: photo with image, text file with content, both in the source list, the photo not in the chronology
    expect(sessionTranscript.context.map((contextItem) => contextItem.head)).toEqual([
      "Kontext · Karte 2: Standplan",
      "Kontext · Foto F-001, IMG_0007.jpg",
      "Kontext · Zwischenstand",
    ]);
    expect(sessionTranscript.context[1]!.images).toEqual([{ sourceId: ids.photo }]);
    expect(sessionTranscript.context[2]!.body).toBe("Volltext: Zwischenstand\nerste Runde");
    expect(sessionTranscript.entries.some((entry) => entry.kind === "photo")).toBe(false);
    expect(sessionTranscript.header.sources).toContain("F-001");
    expect(sessionTranscript.header.sources).toContain("N-01");
  });

  it("describes a photo kept as context in its text and as the image's alternative text", () => {
    // Given: the photo is context
    store.updateSource(ids.photo, { role: "context", contextOrder: 2 });
    // When: it is described
    store.updateSource(ids.photo, { imageDescription: "Der Standplan an der Säule" });
    // Then: the description is the item's text and belongs to its image
    expect(createSessionTranscript(store, sessionId).context[1]).toMatchObject({
      body: "Bildbeschreibung: Der Standplan an der Säule",
      images: [{ sourceId: ids.photo, imageDescription: "Der Standplan an der Säule" }],
    });
  });

  it("companion log and variables: new columns only with context", () => {
    // When: the photo becomes context
    store.updateSource(ids.photo, { role: "context" });
    const sessionTranscript = createSessionTranscript(store, sessionId);
    const rows = formatCompanionLogCsv(store, sessionTranscript)
      .replace(/^﻿/, "")
      .trim()
      .split(/\r?\n/)
      .map((line) => line.split(";"));
    // Then: companion log and variables show role, context and origin
    const head = rows[0]!;
    const getColumn = (row: string[], name: string) => row[head.indexOf(name)]?.replace(/^"|"$/g, "");
    const photo = rows.find((row) => row[0] === "F-001")!;
    const page = rows.find((row) => row[0] === "T-01")!;
    expect(getColumn(photo, "Rolle")).toBe("Kontext");
    expect(getColumn(photo, "Zeit stammt aus")).toBe("Kontext, bewusst ohne Uhrzeit (Lage 09:41:12 ruht)");
    expect(getColumn(page, "Rolle")).toBe("Chronologie und Kontext");
    expect(getColumn(page, "Kontext")).toBe("1: Karte 2: Standplan");
    expect(getColumn(page, "Kontext entstanden")).toBe("am Vorabend");
    const documentVariables = getDocumentVariables(sessionTranscript, "x");
    expect(documentVariables[1]![documentVariables[0]!.indexOf("Kontextstücke")]).toBe(2);
  });

  it("without context: no new columns, no new fingerprint", () => {
    // When: nothing is context
    for (const diaryEntry of store.listDiaryEntries(sessionId))
      store.updateDiaryEntry(diaryEntry.id, { role: "timeline" });
    const sessionTranscript = createSessionTranscript(store, sessionId);
    // Then: no new columns or variables
    expect(sessionTranscript.context).toEqual([]);
    expect(sessionTranscript.header).not.toHaveProperty("contextCount");
    expect(formatCompanionLogCsv(store, sessionTranscript)).not.toContain("Rolle");
    expect(getDocumentVariables(sessionTranscript, "x")[0]).not.toContain("Kontextstücke");
    // Then: stored context fields do not change the fingerprint as long as nothing is context
    const before = getExportFingerprint(store, sessionId, SETTINGS).content;
    store.updateSource(ids.photo, { contextMade: "egal", contextOrder: 4 });
    expect(getExportFingerprint(store, sessionId, SETTINGS).content).toBe(before);
  });

  it("fingerprint: changing the title or order of the context makes the export outdated", () => {
    // Given: the photo is context
    store.updateSource(ids.photo, { role: "context", contextOrder: 2 });
    const fingerprintBefore = getExportFingerprint(store, sessionId, SETTINGS).content;
    // When: title, then order are changed
    store.updateSource(ids.photo, { title: "Lageplan" });
    const fingerprintAfterTitle = getExportFingerprint(store, sessionId, SETTINGS).content;
    store.updateSource(ids.photo, { contextOrder: 0 });
    const fingerprintAfterOrder = getExportFingerprint(store, sessionId, SETTINGS).content;
    // Then: every change changes the fingerprint
    expect(new Set([fingerprintBefore, fingerprintAfterTitle, fingerprintAfterOrder]).size).toBe(3);
  });

  it("montage stays the same when a diary entry without position becomes context", () => {
    // Given: an entry without time of day (so without position)
    const diaryEntry = store.addDiaryEntry({
      sessionId,
      frames: [{ sourceId: ids.page }],
      notedAtPlainDateTimeMs: null,
    });
    const before = createSessionTranscript(store, sessionId).header.montageVideoId;
    // When: it becomes context
    store.updateDiaryEntry(diaryEntry.id, { role: "context" });
    // Then: the first two blocks of the montage ID stay
    expect(createSessionTranscript(store, sessionId).header.montageVideoId).toBe(before);
  });
});

function getPlainDateTimeMsAt(hours: number, minutes: number, seconds = 0) {
  return Date.UTC(2026, 8, 14, hours, minutes, seconds);
}
