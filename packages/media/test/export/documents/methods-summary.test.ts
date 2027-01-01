/**
 * Figures per session for the overview and the table for the methods section (`packages/media/src/export/documents/methods-numbers.ts`,
 * `packages/media/src/export/documents/methods-table.shared.ts`), including sources far from the session's date (#226).
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore, type ExportSettings } from "@feldspur/core";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { analyzeSession } from "../../../src/analysis/analyze.ts";
import { applyImport, scanPaths } from "../../../src/import/import.ts";
import { createSessionTranscript } from "../../../src/session-transcript/session-transcript.ts";
import { hasFFmpeg, makeDiaryPage, makePhoto, makeSyncAudio, makeSyncDay } from "../../fixtures.ts";
import { isNearDate } from "../../../src/dataset/field-calendar.shared.ts";
import { getMethodsSummary } from "../../../src/export/methods-summary.ts";
import { getOutputTable } from "../../../src/export/documents/methods-table.shared.ts";
import { getExportFingerprint } from "../../../src/export/last-export/export-state.ts";

const SETTINGS: ExportSettings = {
  video: true,
  resolve: false,
  mixAudio: true,
  realtime: true,
  deviceTracks: true,
  viewer: true,
  readme: true,
  changeLog: true,
  manifest: true,
  roCrate: false,
  originals: false,
  videoHeight: 720,
  videoFps: 25,
  videoQuality: "balanced",
};

describe.skipIf(!hasFFmpeg())("Figures for the methods section table", () => {
  let folder: string;
  let store: ProjectStore;
  let sessionId: string;
  const findSource = (fileName: string) => store.listSources(sessionId).find((source) => source.fileName === fileName)!;
  const getSummary = (settings = SETTINGS) => getMethodsSummary(store, sessionId, settings);
  const getRows = (kind: string) => getSummary().material.filter((row) => row.sourceKind === kind);

  // Given: an aligned market day with recorder, camera, two photos, a diary page with one entry
  // and a typed entry without scan
  beforeAll(async () => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-methods-"));
    const raw = join(folder, "roh");
    makeSyncDay(raw);
    makeDiaryPage(join(raw, "Tagebuch_S01.jpg"), 1);
    makePhoto(join(raw, "IMG_20260914_101630.jpg"), "0x8a4fbf");
    makePhoto(join(raw, "IMG_20260914_102000.jpg"), "0x2f6b3a");
    store = ProjectStore.open(":memory:");
    sessionId = store.addSession({ title: "Testmarkt", date: "2026-09-14" }).id;
    applyImport(store, sessionId, await scanPaths([raw]));
    store.setReferenceDevice(findSource("ZOOM0001.m4a").deviceId!);
    await analyzeSession(store, sessionId);
    for (const anchor of store.listAnchors(sessionId).filter((proposedAnchor) => proposedAnchor.proposed))
      store.confirmAnchor(anchor.id);
    store.addDiaryEntry({
      sessionId,
      frames: [{ sourceId: findSource("Tagebuch_S01.jpg").id, scanPageIndex: 0, x: 0, y: 0, width: 1, height: 0.5 }],
      notedAtPlainDateTimeMs: Date.UTC(2026, 8, 14, 10, 12),
      diaryEntryMode: "short",
      shortText: "Ankunft, Stände bauen auf",
    });
    store.addDiaryEntry({
      sessionId,
      frames: [],
      notedAtPlainDateTimeMs: Date.UTC(2026, 8, 14, 10, 20),
      diaryEntryMode: "short",
      shortText: "Erster Kunde",
    });
  });
  afterAll(() => {
    store?.close();
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  it("counts as clock without alignment only devices with their own clock, not the diary", () => {
    // Given: recorder (reference) and camera (anchor) are aligned, the photos and the diary are open
    const withoutClock = store.listSources(sessionId).filter((source) => source.sourceKind === "diary");
    expect(withoutClock.length).toBeGreaterThan(0);
    // Then: only the photo device counts, as on the “Abgleichen” (align) tab
    expect(getSummary().unsynced).toBe(1);
  });

  it("counts every file exactly once, per kind and device", () => {
    const files = getSummary().material.reduce((fileSum, row) => fileSum + row.files, 0);
    expect(files).toBe(store.listSources(sessionId).length);
    expect(getRows("photo").reduce((fileSum, row) => fileSum + row.files, 0)).toBe(2);
  });

  it("sums up the duration only for audio and video", () => {
    const audio = store.listSources(sessionId).filter((source) => source.sourceKind === "audio");
    expect(getRows("audio").reduce((durationSum, row) => durationSum + row.durationMs, 0)).toBe(
      audio.reduce((durationSum, source) => durationSum + (source.durationMs ?? 0), 0),
    );
    expect(getRows("photo").every((row) => row.durationMs === 0)).toBe(true);
  });

  it("lists the diary in one row without device and also counts diary entries without scan", () => {
    expect(getRows("diary")).toEqual([expect.objectContaining({ device: "", files: 1, diaryEntries: 2 })]);
  });

  it("does not count a context text typed in the app as an entry of the diary", () => {
    store.history.record("Kontext", () =>
      store.addDiaryEntry({
        sessionId,
        notedAtPlainDateTimeMs: null,
        role: "context",
        diaryEntryMode: "full",
        fullText: "Standplan",
      }),
    );
    expect(getRows("diary")[0]!.diaryEntries).toBe(2);
    store.history.undo();
  });

  it("names per row what the positions are based on", () => {
    // Photos with time of day in the file name; the diary page lies at the noted time
    expect(getRows("photo").map((row) => row.basis)).toEqual([{ filename: 2 }]);
    expect(getRows("diary")[0]!.basis).toEqual({ diary: 1 });
  });

  it("names the correction of the device clock where one was applied", () => {
    // The camera is aligned via an anchor to the recorder (reference clock): its clock is corrected
    const { resolvedTimeline } = createSessionTranscript(store, sessionId);
    const applied = new Set(
      [...resolvedTimeline.placements.values()].map((placement) => placement.deviceCorrectionMs).filter(Boolean),
    );
    expect(applied.size).toBeGreaterThan(0);
    expect(new Set(getSummary().material.flatMap((row) => row.correctionsMs))).toEqual(applied);
    expect(getRows("audio").flatMap((row) => row.correctionsMs)).toEqual([]);
  });

  it("describes the export like the session transcript: lines, length and montage ID", () => {
    const sessionTranscript = createSessionTranscript(store, sessionId, { montageMode: "realtime" });
    expect(getSummary().expectedExportOutput).toMatchObject({
      sessionTranscriptLineCount: sessionTranscript.entries.length,
      durationMs: sessionTranscript.plan.durationMs,
      montageModeLabel: "Echtzeit",
      montageId: sessionTranscript.header.montageId,
      video: true,
    });
  });

  it("names who was present in the field (= „Forschende im Feld“), with the initials where no short label is entered", () => {
    expect(getSummary().presentPersons).toEqual([]);
    // When: two of three researchers were present, one of them with a short label and an ORCID iD of her own
    const mara = store.addPerson({ name: "Mara Beispiel", short: "Ma", orcid: "0000-0002-1825-0097" });
    store.addPerson({ name: "Kim Abwesend" });
    const jo = store.addPerson({ name: "Jo Muster" });
    for (const person of [jo, mara]) store.setPersonPresent(sessionId, person.id, true);
    // Then: they stand in the order of the project's researchers
    expect(getSummary().presentPersons).toEqual([
      { name: "Mara Beispiel", short: "Ma", orcid: "0000-0002-1825-0097" },
      { name: "Jo Muster", short: "JM" },
    ]);
  });

  it("lists a diary page whose diary entries are all context as context without time of day", () => {
    // When: the entry on the page becomes context, then the page no longer counts as “noted time”
    const diaryEntry = store.listDiaryEntries(sessionId).find((candidate) => candidate.frames.length)!;
    store.history.record("Kontext", () => store.updateDiaryEntry(diaryEntry.id, { role: "context" }));
    expect(getRows("diary")[0]!.basis).toEqual({ context: 1 });
    // When: undone, then everything is as before
    store.history.undo();
    expect(getRows("diary")[0]!.basis).toEqual({ diary: 1 });
  });

  it("knows whether the export already exists like this", () => {
    // Given: never exported yet
    expect(getSummary()).toMatchObject({ exported: "none", exportedAt: null });
    // When: an export is stored, then it exists like this
    store.saveExportRecord({
      sessionId,
      exportedAt: "2026-09-15T08:00:00.000Z",
      folder,
      files: [],
      durationMs: 1000,
      exportSettings: SETTINGS,
      fingerprint: getExportFingerprint(store, sessionId, SETTINGS),
    });
    expect(getSummary()).toMatchObject({ exported: "current", exportedAt: "2026-09-15T08:00:00.000Z" });
    // When: asked with different settings or the session changes, then no longer
    expect(getSummary({ ...SETTINGS, video: false }).exported).toBe("stale");
    store.updateSession(sessionId, { place: "Marktplatz" });
    expect(getSummary().exported).toBe("stale");
  });

  it("promises no current export if its files are missing in the folder (#229)", () => {
    // Given: an export of the current state whose files are not (or no longer) in the folder
    store.saveExportRecord({
      sessionId,
      exportedAt: "2026-09-15T08:00:00.000Z",
      folder: join(folder, "deleted"),
      files: ["2026-09-14_Testmarkt.docx"],
      durationMs: 1000,
      exportSettings: SETTINGS,
      fingerprint: getExportFingerprint(store, sessionId, SETTINGS),
    });
    // Then: it counts as missing, not as current
    expect(getSummary().exported).toBe("missing");
  });
});

describe.skipIf(!hasFFmpeg())("Sources far from the session's date (#226)", () => {
  let folder: string;
  let store: ProjectStore;

  // Given: a recording from 14.09.2026 and a photo whose camera clock was reset to 2019
  beforeAll(async () => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-far-"));
    makeSyncAudio(join(folder, "ZOOM0001.m4a"), { seconds: 4, creationTime: "2026-09-14T08:15:00.000000Z" });
    makePhoto(join(folder, "Foto.jpg"), "0x8a4fbf", {
      make: "Testwerk",
      model: "TK-1",
      dateTimeOriginal: "2019:01:01 00:00:10",
    });
    store = ProjectStore.open(":memory:");
  });
  afterAll(() => {
    store?.close();
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  it.each`
    scenario                | date            | far  | marks
    ${"camera clock reset"} | ${"2026-09-14"} | ${1} | ${1}
    ${"date mistyped"}      | ${"2026-10-01"} | ${2} | ${0}
  `("$scenario: $far far away, marks in the field calendar: $marks", async ({ date, far, marks }) => {
    const sessionId = store.addSession({ title: `Weit weg ${date}`, date }).id;
    applyImport(store, sessionId, await scanPaths([folder]));
    const summary = getMethodsSummary(store, sessionId, SETTINGS);
    // Then: the row counts what lies far away
    expect(summary.expectedExportOutput.farFromDate).toBe(far);
    // And: the field calendar shows only what belongs to the day, so the axis stays readable
    expect(summary.marks).toHaveLength(marks);
    expect(
      summary.marks.every(
        (mark) => isNearDate(date, mark.startPlainDateTimeMs) && isNearDate(date, mark.endPlainDateTimeMs),
      ),
    ).toBe(true);
    // And: the key figures name no length with five-digit hours
    const scope = getOutputTable([summary]).rows.find((row) => row[1] === "Montagevideo")![3];
    expect(scope).toBe(`Länge unklar, ${far === 1 ? "1 Quelle" : `${far} Quellen`} weit weg vom Datum, Echtzeit`);
  });
});
