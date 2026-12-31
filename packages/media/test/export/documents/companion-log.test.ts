/**
 * What the companion log (`formatCompanionLogCsv`, `packages/media/src/export/documents/companion-log.ts`) says about each file beyond
 * its evidence: what is still open and what became of the original. With a project in memory and without media files.
 */
import { ExportSettings, ProjectExportDefaults, ProjectStore, type Source } from "@feldspur/core";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { formatCompanionLogCsv, type CompanionLogDetails } from "../../../src/export/documents/companion-log.ts";
import { createSessionTranscript } from "../../../src/session-transcript/session-transcript.ts";
import { getExportFingerprint } from "../../../src/export/last-export/export-state.ts";

describe("Companion log", () => {
  let store: ProjectStore;
  let sessionId: string;
  let recorderId: string;
  let cameraId: string;
  beforeEach(() => {
    store = ProjectStore.open(":memory:");
    sessionId = store.addSession({ title: "Testmarkt", date: "2026-09-14" }).id;
    recorderId = store.addDevice({ sessionId, label: "Rekorder" }).id;
    cameraId = store.addDevice({ sessionId, label: "Kamera" }).id;
    store.setReferenceDevice(recorderId);
  });
  afterEach(() => store.close());

  let sourceCount = 0;
  const addSource = (sourceKind: Source["sourceKind"], deviceId: string, more: Partial<Source> = {}) =>
    store.addSource({
      sessionId,
      deviceId,
      sourceKind,
      fileName: `Datei-${++sourceCount}`,
      originalPath: "/x",
      sizeBytes: 1,
      metadata: {},
      sha256: sourceCount.toString(16).padStart(64, "0"),
      durationMs: null,
      ...more,
    });
  const addTime = (source: Source, plainDateTimeMs: number, evidenceKind: "metadata" | "filename" = "metadata") =>
    store.addEvidence({
      sourceId: source.id,
      evidenceKind,
      clock: "device",
      uncertaintyMs: 1000,
      detail: "Metadaten",
      plainDateTimeMs,
    });
  /** One column of the companion log, by the short label of the file. */
  const getColumn = (name: string, details?: CompanionLogDetails): Record<string, string> => {
    const [head, ...rows] = formatCompanionLogCsv(store, createSessionTranscript(store, sessionId), details)
      .replace(/^\uFEFF/, "")
      .trim()
      .split("\r\n")
      .map((line) => line.split(";"));
    return Object.fromEntries(rows.map((row) => [row[0]!, row[head!.indexOf(name)]!]));
  };

  it("names what is still open in the row of the file", () => {
    // Given: a certain photo, one with two times that are an hour apart, one without a time, one of a device whose
    // clock is not synced, and one that is context
    const certain = addSource("photo", recorderId);
    addTime(certain, getPlainDateTimeMsAt(10));
    const contradictory = addSource("photo", recorderId);
    addTime(contradictory, getPlainDateTimeMsAt(10));
    addTime(contradictory, getPlainDateTimeMsAt(11), "filename");
    const untimed = addSource("photo", recorderId);
    const waiting = addSource("photo", cameraId);
    addTime(waiting, getPlainDateTimeMsAt(10, 5));
    const context = addSource("photo", recorderId, { role: "context" });
    // When
    const openWork = getColumn("Offene Punkte");
    // Then
    expect(openWork).toEqual({
      [certain.label]: "",
      [contradictory.label]: "Widerspruch zwischen Zeitbelegen, größter Abstand 1:00:00",
      [untimed.label]: "keine Uhrzeit",
      [waiting.label]: "Lage unsicher, Uhr von Kamera nicht abgeglichen",
      [context.label]: "",
    });
  });

  it("counts the pages of a diary scan that nobody sorted", () => {
    // Given: a PDF of four pages: one with an entry, one marked as empty, one with an entry that lacks its time
    const scan = addSource("diary", recorderId, { fileName: "Tagebuch.pdf" });
    store.saveScanPageCount(scan.id, scan.sha256, 4);
    const addDiaryEntry = (scanPageIndex: number, notedAtPlainDateTimeMs: number | null) =>
      store.addDiaryEntry({
        sessionId,
        frames: [{ sourceId: scan.id, scanPageIndex, x: 0, y: 0, width: 1, height: 1 }],
        notedAtPlainDateTimeMs,
        diaryEntryMode: "short",
        shortText: "Ankunft",
      });
    addDiaryEntry(0, getPlainDateTimeMsAt(10));
    store.updateScanPage(scan.id, 1, { hasNoDiaryEntry: true });
    const lateDiaryEntry = addDiaryEntry(2, null);
    // Then
    expect(getColumn("Offene Punkte")).toEqual({ [scan.label]: "2 Scanseiten nicht eingeordnet" });
    // When: the time is entered
    store.updateDiaryEntry(lateDiaryEntry.id, { notedAtPlainDateTimeMs: getPlainDateTimeMsAt(11) });
    // Then
    expect(getColumn("Offene Punkte")).toEqual({ [scan.label]: "1 Scanseite nicht eingeordnet" });
  });

  it("makes an export outdated when open work is settled", () => {
    // Given: a scan page without an entry
    const scan = addSource("diary", recorderId, { fileName: "Tagebuch.jpg" });
    const getContent = () =>
      getExportFingerprint(store, sessionId, ExportSettings.parse(ProjectExportDefaults.parse({}))).content;
    const contentBefore = getContent();
    // When: it is marked as empty
    store.updateScanPage(scan.id, 0, { hasNoDiaryEntry: true });
    // Then
    expect(getContent()).not.toBe(contentBefore);
  });

  it.each`
    state           | text
    ${"ok"}         | ${"unverändert"}
    ${"unchecked"}  | ${"vorhanden, nicht geprüft"}
    ${"changed"}    | ${"geändert"}
    ${"missing"}    | ${"fehlt"}
    ${"unreadable"} | ${"nicht lesbar"}
  `("says about an original that is $state: $text", ({ state, text }) => {
    const photo = addSource("photo", recorderId);
    expect(getColumn("Original bei der Ausgabe", { originalStates: new Map([[photo.id, state]]) })).toEqual({
      [photo.label]: text,
    });
    // And: without a check the column stays empty
    expect(getColumn("Original bei der Ausgabe")).toEqual({ [photo.label]: "" });
  });

  it("names the kinds of files in German", () => {
    const sources = (["audio", "video", "photo", "diary", "note"] as const).map((sourceKind) =>
      addSource(sourceKind, recorderId),
    );
    expect(getColumn("Art")).toEqual(
      Object.fromEntries(
        ["Ton", "Video", "Foto", "Tagebuch", "Notiz"].map((name, index) => [sources[index]!.label, name]),
      ),
    );
  });

  it("names of an original only the last folder and the file", () => {
    const photo = addSource("photo", recorderId, { originalPath: "/Users/mara/Feld/Kamera/IMG_0221.jpg" });
    expect(getColumn("Originalpfad (letzter Ordner und Datei)")).toEqual({ [photo.label]: "Kamera/IMG_0221.jpg" });
  });

  it("says durations with hours, and corrections and gains with a word first, so that no cell needs an apostrophe", () => {
    // Given: a recording of the reference device, and one of a camera whose clock is 2:47 slow
    const reference = addSource("audio", recorderId, { durationMs: 600_000 });
    addTime(reference, getPlainDateTimeMsAt(10));
    store.updateDevice(cameraId, { clockOffsetMs: -167_000, offsetBasis: "manual" });
    const late = addSource("video", cameraId, { durationMs: 60_000 });
    addTime(late, getPlainDateTimeMsAt(10));
    const appliedVolumes = new Map([
      [reference.id, { gainDb: 1.1, isVolumeCompressed: true }],
      [late.id, { gainDb: -2, isVolumeCompressed: false }],
    ]);
    // Then
    expect(getColumn("Unsicherheit (h:mm:ss)")[reference.label]).toBe("± 0:00:01");
    expect(getColumn("Im Montagevideo ab (h:mm:ss)")).toEqual({
      [reference.label]: "0:00:00",
      [late.label]: "0:02:47",
    });
    expect(getColumn("Uhrkorrektur (h:mm:ss)")).toEqual({ [reference.label]: "", [late.label]: "um +0:02:47" });
    expect(getColumn("Lautstärke im Montagevideo", { appliedVolumes })).toEqual({
      [reference.label]: "Anhebung 1,1 dB, Kompressor",
      [late.label]: "Absenkung 2,0 dB",
    });
    expect(formatCompanionLogCsv(store, createSessionTranscript(store, sessionId), { appliedVolumes })).not.toContain(
      "'",
    );
  });
});

function getPlainDateTimeMsAt(hours: number, minutes = 0) {
  return Date.UTC(2026, 8, 14, hours, minutes);
}
