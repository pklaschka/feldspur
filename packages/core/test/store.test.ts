/**
 * Reading and writing the project file (`packages/core/src/db/store.ts`): save and reopen, remove sources with their
 * dependents, short labels, reference clock, input validation and handling foreign or newer files. Partly with real
 * files in a temporary folder, partly in memory (`:memory:`).
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { ProjectStore, SCHEMA_VERSION } from "../src/db/store.ts";
import { resolveTimeline } from "../src/resolve.ts";
import { toPlainTimeString } from "../src/time.ts";
import { getPlainDateTimeMsAt } from "./scenario.ts";

let folder: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "feldspur-"));
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

describe("Project file", () => {
  it("stores everything and reads it back the same after reopening", () => {
    // Given: a project with session, devices, sources, evidence, anchor and diary
    const file = join(folder, "test.feldspur");
    const store = ProjectStore.create(file, { projectName: "Markt" });
    const { session, audio, video, page } = seed(store);
    // When: it is closed and reopened
    store.close();

    const again = ProjectStore.open(file);
    // Then: details and sources are the same, and the timeline yields the same positions
    expect(again.getMeta("project_name")).toBe("Markt");
    expect(again.getMeta("format")).toBe("feldspur-project");
    const input = again.loadResolveInput(session.id);
    expect(input.sources.map((source) => source.label)).toEqual(["A-01", "T-01", "V-01"]);
    expect(input.session.extra).toEqual({ doi: "" });
    expect(input.diaryEntries[0]!.frames[0]).toEqual({
      sourceId: page.id,
      scanPageIndex: 0,
      x: 0,
      y: 0,
      width: 1,
      height: 1,
    });
    const timeline = resolveTimeline(input);
    expect(toPlainTimeString(timeline.placements.get(video.id)!.startPlainDateTimeMs)).toBe("10:16:00");
    expect(toPlainTimeString(timeline.placements.get(audio.id)!.startPlainDateTimeMs)).toBe("10:15:00");
    expect(toPlainTimeString(timeline.placements.get(page.id)!.startPlainDateTimeMs)).toBe("10:12:00");
    again.close();
  });

  it("forms episodes only on request and remembers the choice", () => {
    const file = join(folder, "episoden.feldspur");
    const store = ProjectStore.create(file, { projectName: "x" });
    const session = store.addSession({ title: "Markt", date: "2026-09-14" });
    // Then: a new session forms no episodes
    expect(session.episodes).toBe(false);
    // When: episodes are switched on and the project is reopened, they stay on
    store.updateSession(session.id, { episodes: true });
    store.close();
    const again = ProjectStore.open(file);
    expect(again.getSession(session.id).episodes).toBe(true);
    again.close();
  });

  it("notes who was present at a session, and forgets it with the session or the person, undoably", () => {
    // Given: two researchers, both present at the session
    const store = ProjectStore.open(":memory:");
    const session = store.addSession({ title: "Testmarkt", date: "2026-09-14" });
    const personA = store.addPerson({ name: "Testperson A" });
    const personB = store.addPerson({ name: "Testperson B" });
    store.setPersonPresent(session.id, personA.id, true);
    store.setPersonPresent(session.id, personB.id, true);
    // When: one is noted twice, then removed from the project
    store.setPersonPresent(session.id, personA.id, true);
    store.history.record("Person entfernt", () => store.deletePerson(personB.id));
    // Then: the other stays present once
    expect(store.getPresentSessionIdsByPerson()).toEqual(new Map([[personA.id, [session.id]]]));
    // When: undone, the removed person is present again
    store.history.undo();
    expect(store.getPresentSessionIdsByPerson().get(personB.id)).toEqual([session.id]);
    // When: taken back, then the session goes; nobody is present anywhere
    store.setPersonPresent(session.id, personB.id, false);
    store.deleteSession(session.id);
    expect(store.getPresentSessionIdsByPerson().size).toBe(0);
    store.close();
  });

  it("keeps a row only for scan pages where something is entered, and undoes a change", () => {
    // Given: a diary scan
    const store = ProjectStore.open(":memory:");
    const { session, page } = seed(store);
    // When: its second page gets a label and is turned
    store.history.record("Seitenzählung geändert", () => {
      store.updateScanPage(page.id, 1, { ownDiaryPageLabel: "A1" });
      store.updateScanPage(page.id, 1, { rotationDegrees: 90 });
    });
    // Then: that page has a row with both, the first page none
    expect(store.listScanPages(session.id)).toEqual([
      {
        sourceId: page.id,
        scanPageIndex: 1,
        ownDiaryPageLabel: "A1",
        isScanSpread: null,
        hasNoDiaryEntry: false,
        rotationDegrees: 90,
      },
    ]);
    expect(store.getScanPage(page.id, 0)).toMatchObject({ ownDiaryPageLabel: null, rotationDegrees: 0 });
    // When: everything is taken back on the page, its row goes
    store.history.record("Seitenzählung geändert", () =>
      store.updateScanPage(page.id, 1, { ownDiaryPageLabel: null, rotationDegrees: 0 }),
    );
    expect(store.listScanPages(session.id)).toEqual([]);
    // When: that is undone, the row is back as it was
    store.history.undo();
    expect(store.getScanPage(page.id, 1)).toMatchObject({ ownDiaryPageLabel: "A1", rotationDegrees: 90 });
    store.close();
  });

  it("uses a PDF page count only for the file it was read from, and forgets the scan pages with their session", () => {
    // Given: a diary scan with a counted page count and a label on a scan page
    const store = ProjectStore.open(":memory:");
    const { session, page } = seed(store);
    store.saveScanPageCount(page.id, page.sha256, 5);
    store.updateScanPage(page.id, 0, { hasNoDiaryEntry: true });
    // Then: the count is known
    expect(store.getScanPageCounts(session.id)).toEqual(new Map([[page.id, 5]]));
    // When: the original is replaced by another file, the count no longer applies
    store.updateSource(page.id, { sha256: fakeSha256(9) });
    expect(store.getScanPageCounts(session.id)).toEqual(new Map());
    // When: the session is deleted, its scan pages go with it
    store.deleteSession(session.id);
    expect(store.listScanPages(session.id)).toEqual([]);
    store.close();
  });

  it("removes a source with evidence, anchors, frames and empty device", () => {
    const store = ProjectStore.create(join(folder, "del.feldspur"), { projectName: "x" });
    const { session, cam, video, page, audio } = seed(store);
    // When: the camera's only video is removed, evidence, anchors and the empty camera disappear
    store.deleteSource(video.id);
    const input = store.loadResolveInput(session.id);
    expect(input.sources.map((source) => source.label)).toEqual(["A-01", "T-01"]);
    expect(input.evidence.every((evidence) => evidence.sourceId !== video.id)).toBe(true);
    expect(input.anchors).toEqual([]);
    expect(store.listDevices(session.id).some((device) => device.id === cam.id)).toBe(false);
    // When: the diary page is removed, so is its entry
    store.deleteSource(page.id);
    expect(store.listDiaryEntries(session.id)).toEqual([]);
    // The reference device with its remaining source stays.
    expect(store.listDevices(session.id).map((device) => device.label)).toEqual(["Diktiergerät"]);
    expect(store.getSource(audio.id).label).toBe("A-01");
    store.close();
  });

  it("stores transcript lines per source and removes them with the source", () => {
    const store = ProjectStore.open(":memory:");
    const { session, video, audio } = seed(store);
    // Given: two lines for the recorder (created in the wrong order) and one for the video
    const laterLine = store.addTranscriptLine({
      sourceId: audio.id,
      atMediaMs: 70_000,
      speaker: "H",
      text: "Zwölf Jahre",
    });
    store.addTranscriptLine({ sourceId: audio.id, atMediaMs: 66_000, speaker: "B1", text: "Wie lange schon?" });
    store.addTranscriptLine({ sourceId: video.id, atMediaMs: 1_000, text: "Ruf im Hintergrund" });
    // Then: they come back sorted by time
    expect(
      store
        .listTranscriptLines(session.id)
        .filter((line) => line.sourceId === audio.id)
        .map((line) => line.speaker),
    ).toEqual(["B1", "H"]);
    // When: a line is changed, the new text is stored
    store.updateTranscriptLine(laterLine.id, { text: "Zwölf Jahre, seit mein Vater…" });
    expect(store.getTranscriptLine(laterLine.id).text).toBe("Zwölf Jahre, seit mein Vater…");
    // When: the video is removed, so is its line
    store.deleteSource(video.id);
    expect(store.listTranscriptLines(session.id)).toHaveLength(2);
    // When: a line is deleted, only the other one remains
    store.deleteTranscriptLine(laterLine.id);
    expect(store.listTranscriptLines(session.id).map((line) => line.text)).toEqual(["Wie lange schon?"]);
    store.close();
  });

  it("assigns short labels consecutively per kind", () => {
    const store = ProjectStore.open(":memory:");
    const { session } = seed(store);
    expect(store.nextLabel(session.id, "video")).toBe("V-02");
    expect(store.nextLabel(session.id, "photo")).toBe("F-001");
    store.close();
  });

  it("rejects the same file twice in a session", () => {
    const store = ProjectStore.open(":memory:");
    const { session } = seed(store);
    expect(() =>
      store.addSource({
        sessionId: session.id,
        deviceId: null,
        sourceKind: "audio",
        fileName: "kopie.m4a",
        originalPath: "/y",
        sizeBytes: 1,
        sha256: fakeSha256(1),
        durationMs: 1,
      }),
    ).toThrow();
    store.close();
  });

  it("there is at most one reference clock per session", () => {
    const store = ProjectStore.open(":memory:");
    const { session, zoom, cam } = seed(store);
    // When: the camera becomes the reference
    store.setReferenceDevice(cam.id);
    // Then: the recorder no longer is
    const devs = store.listDevices(session.id);
    expect(devs.find((device) => device.id === cam.id)!.isReference).toBe(true);
    expect(devs.find((device) => device.id === zoom.id)!.isReference).toBe(false);
    store.close();
  });

  it("rejects a session without a title or with a German date", () => {
    const store = ProjectStore.open(":memory:");
    expect(() => store.addSession({ title: "", date: "2026-09-14" })).toThrow();
    expect(() => store.addSession({ title: "x", date: "14.09.2026" })).toThrow();
    store.close();
  });

  it("lists the sessions of one day in the order they were created", () => {
    const store = ProjectStore.open(":memory:");
    for (const title of ["Nachmittag", "Abend", "Vormittag"]) store.addSession({ title, date: "2026-09-15" });
    store.addSession({ title: "Vortag", date: "2026-09-14" });
    expect(store.listSessions().map((session) => session.title)).toEqual([
      "Vortag",
      "Nachmittag",
      "Abend",
      "Vormittag",
    ]);
    store.close();
  });

  describe("the last export of a session", () => {
    const EXPORT = {
      files: ["a.docx"],
      durationMs: 1000,
      exportSettings: { video: false, resolve: false, mixAudio: true, realtime: true },
      fingerprint: { version: 7, content: "x", originals: {} },
    };

    it.each`
      situation                           | exports                                                                                           | lastExportFolder
      ${"never exported"}                 | ${[]}                                                                                             | ${null}
      ${"two folders, both finished"}     | ${[{ folder: "/A", day: 16 }, { folder: "/B", day: 17 }]}                                         | ${"/B"}
      ${"the newer one was not finished"} | ${[{ folder: "/A", day: 16 }, { folder: "/B", day: 17, isIncomplete: true }]}                     | ${"/A"}
      ${"none was finished"}              | ${[{ folder: "/A", day: 16, isIncomplete: true }, { folder: "/B", day: 17, isIncomplete: true }]} | ${"/B"}
    `(
      "is the newest finished one, otherwise the newest: $situation",
      ({
        exports,
        lastExportFolder,
      }: {
        exports: { folder: string; day: number; isIncomplete?: boolean }[];
        lastExportFolder: string | null;
      }) => {
        const store = ProjectStore.open(":memory:");
        const session = store.addSession({ title: "Testmarkt", date: "2026-09-14" });
        for (const { folder: exportFolder, day, isIncomplete = false } of exports)
          store.saveExportRecord({
            ...EXPORT,
            sessionId: session.id,
            folder: exportFolder,
            exportedAt: `2026-09-${day}T09:00:00.000Z`,
            isIncomplete,
          });
        expect(store.getExportRecord(session.id)?.folder ?? null).toBe(lastExportFolder);
        store.close();
      },
    );

    it("leaves out an export whose stored state cannot be read, and keeps the others", () => {
      // Given: two exports, one of them with a fingerprint no version of Feldspur wrote
      const file = join(folder, "a.feldspur");
      const store = ProjectStore.create(file, { projectName: "A" });
      const session = store.addSession({ title: "Testmarkt", date: "2026-09-14" });
      for (const [exportFolder, day] of [
        ["/A", 16],
        ["/B", 17],
      ] as const)
        store.saveExportRecord({
          ...EXPORT,
          sessionId: session.id,
          folder: exportFolder,
          exportedAt: `2026-09-${day}T09:00:00.000Z`,
        });
      store.close();
      const db = new Database(file);
      db.prepare("UPDATE export_records SET fingerprint = '[]' WHERE folder = '/B'").run();
      db.close();
      // Then: the readable one is the last export
      const reopenedStore = ProjectStore.open(file);
      expect(reopenedStore.listExportRecords(session.id).map((exportRecord) => exportRecord.folder)).toEqual(["/A"]);
      expect(reopenedStore.getExportRecord(session.id)?.folder).toBe("/A");
      reopenedStore.close();
    });
  });

  it("does not open a file from a newer version", () => {
    // Given: a file whose schema is one version newer
    const file = join(folder, "new.feldspur");
    const db = new Database(file);
    db.pragma(`user_version = ${SCHEMA_VERSION + 1}`);
    db.close();
    // Then: Feldspur rejects it with a note
    expect(() => ProjectStore.open(file)).toThrow("core/db.schemaTooNew");
  });

  it("a new project does not overwrite an existing one", () => {
    const file = join(folder, "a.feldspur");
    ProjectStore.create(file, { projectName: "A" }).close();
    expect(() => ProjectStore.create(file, { projectName: "B" })).toThrow("core/db.projectExists");
  });
});

function seed(store: ProjectStore) {
  const session = store.addSession({ title: "Testmarkt", date: "2026-09-14", place: "Testmarkt", extra: { doi: "" } });
  const person = store.addPerson({ name: "Testperson A" });
  const zoom = store.addDevice({
    sessionId: session.id,
    label: "Diktiergerät",
    personId: person.id,
    isReference: true,
    offsetBasis: "reference",
  });
  const cam = store.addDevice({ sessionId: session.id, label: "Kamera A", personId: person.id });
  const base = { sessionId: session.id, originalPath: "/x", sizeBytes: 1, metadata: {} };
  const audio = store.addSource({
    ...base,
    deviceId: zoom.id,
    sourceKind: "audio",
    fileName: "ZOOM0004.m4a",
    sha256: fakeSha256(1),
    durationMs: 1_590_000,
  });
  const video = store.addSource({
    ...base,
    deviceId: cam.id,
    sourceKind: "video",
    fileName: "C0012.MP4",
    sha256: fakeSha256(2),
    durationMs: 60_000,
  });
  store.addEvidence({
    sourceId: audio.id,
    evidenceKind: "metadata",
    clock: "device",
    plainDateTimeMs: getPlainDateTimeMsAt(10, 15),
    uncertaintyMs: 1000,
    detail: "Metadaten",
  });
  store.addEvidence({
    sourceId: video.id,
    evidenceKind: "metadata",
    clock: "device",
    plainDateTimeMs: getPlainDateTimeMsAt(10, 18, 47),
    uncertaintyMs: 1000,
    detail: "Metadaten",
  });
  store.addAnchor({
    sessionId: session.id,
    kind: "sharp-sound",
    a: { sourceId: audio.id, atMediaMs: 80_000 },
    b: { sourceId: video.id, atMediaMs: 20_000 },
  });
  const page = store.addSource({
    ...base,
    deviceId: null,
    sourceKind: "diary",
    fileName: "Tagebuch_S01.jpg",
    sha256: fakeSha256(3),
    durationMs: null,
  });
  store.addDiaryEntry({
    sessionId: session.id,
    frames: [{ sourceId: page.id }],
    notedAtPlainDateTimeMs: getPlainDateTimeMsAt(10, 12),
    lookbackMs: 7 * 60_000,
    diaryEntryMode: "short",
    shortText: "Ankunft",
  });
  return { session, zoom, cam, audio, video, page };
}

function fakeSha256(seedNumber: number) {
  return seedNumber.toString(16).padStart(64, "0");
}
