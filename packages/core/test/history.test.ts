/**
 * Undo and redo as well as the permanent change log (`packages/core/src/db/history.ts`), plus deleting a session
 * (`deleteSession` in `packages/core/src/db/store.ts`), which must be fully recoverable. Mostly with a project file in
 * memory (`:memory:`).
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { ProjectStore } from "../src/db/store.ts";
import { getPlainDateTimeMsAt } from "./scenario.ts";

describe("a step over many rows", () => {
  it("is undone and redone row for row, whatever stands in the texts", () => {
    // Given: more lines than one statement brings back, one with a text that looks like a logged statement
    const { store, source } = setup();
    const createLines = (firstText: string) =>
      [firstText, ...Array.from({ length: 1200 }, (_unused, index) => `Zeile ${index}`)].map((text, index) => ({
        sourceId: source.id,
        atMediaMs: index * 10,
        speaker: "",
        text,
      }));
    const getTexts = () => store.listTranscriptLines(source.sessionId).map((line) => line.text);
    store.addTranscriptLines(createLines("Ein ' und VALUES(1, 2), VALUES(3,'x'); rowid=7"));
    const textsBefore = getTexts();
    // When: they are replaced in one step
    store.history.record("Zeilen ersetzt", () => {
      store.deleteTranscriptLinesOfSource(source.id);
      store.addTranscriptLines(createLines("Neu: rowid=1").slice(0, 700));
    });
    const textsAfter = getTexts();
    // Then: undo brings back every line, redo the new ones
    store.history.undo();
    expect(getTexts()).toEqual(textsBefore);
    expect(store.history.getLastTouchedRows()).toHaveLength(1201 + 700);
    store.history.redo();
    expect(getTexts()).toEqual(textsAfter);
    store.history.undo();
    expect(getTexts()).toEqual(textsBefore);
  });

  it("reports the row an undone change was about, also when its text looks like another row", () => {
    const { store, source } = setup();
    const line = store.addTranscriptLine({ sourceId: source.id, atMediaMs: 0, text: "VALUES(99, rowid=99" });
    store.history.record("Zeile geändert", () => store.updateTranscriptLine(line.id, { text: "Neu" }));
    store.history.undo();
    expect(store.history.getLastTouchedRows()).toMatchObject([{ table: "transcript_lines", row: { id: line.id } }]);
  });
});

describe("work state (whether an imported line was read)", () => {
  /** A project with an imported line whose text was corrected in one step, the line still marked as unread. */
  function setupWithCorrectedLine() {
    const { store, source, device } = setup();
    const line = store.addTranscriptLine({ sourceId: source.id, atMediaMs: 0, text: "Apfel", isUnreadImport: true });
    store.history.record("Zeile geändert", () => store.updateTranscriptLine(line.id, { text: "Äpfel" }));
    return { store, line, device };
  }

  it("is saved without a step and without a row in the change log, and keeps the history", () => {
    const { store, line } = setupWithCorrectedLine();
    const changeLogBefore = store.history.getChangeLog();
    store.history.saveWorkState("Gelesen", () => store.markTranscriptLinesRead([line.id]));
    expect(store.getTranscriptLine(line.id).isUnreadImport).toBe(false);
    expect(store.history.getState()).toMatchObject({ undo: "Zeile geändert", redo: null });
    expect(store.history.getChangeLog()).toEqual(changeLogBefore);
  });

  it("stays as it is when another change to the row is undone and redone", () => {
    const { store, line } = setupWithCorrectedLine();
    // When: the line is read after the correction, and the correction undone
    store.history.saveWorkState("Gelesen", () => store.markTranscriptLinesRead([line.id]));
    store.history.undo();
    // Then: the text is the old one, the line still counts as read
    expect(store.getTranscriptLine(line.id)).toMatchObject({ text: "Apfel", isUnreadImport: false });
    // When: redone, the same holds
    store.history.redo();
    expect(store.getTranscriptLine(line.id)).toMatchObject({ text: "Äpfel", isUnreadImport: false });
  });

  it("can be saved between undo and redo", () => {
    const { store, line } = setupWithCorrectedLine();
    store.history.undo();
    store.history.saveWorkState("Gelesen", () => store.markTranscriptLinesRead([line.id]));
    expect(store.history.redo()).toBe("Zeile geändert");
    expect(store.getTranscriptLine(line.id)).toMatchObject({ text: "Äpfel", isUnreadImport: false });
  });

  it("refuses a change to anything else and takes it back", () => {
    const { store, device } = setupWithCorrectedLine();
    expect(() =>
      store.history.saveWorkState("Gelesen", () => store.updateDevice(device.id, { label: "Diktiergerät" })),
    ).toThrow("changes more than work state");
    expect(store.getDevice(device.id).label).toBe("Rekorder");
    expect(store.history.getState().undo).toBe("Zeile geändert");
  });
});

describe("a derived value (whether a session's date is unknown)", () => {
  it("goes along with undo and redo, but is not in the change log", () => {
    // Given
    const { store, source } = setup();
    const { sessionId } = source;
    const isDateUnknown = () => store.getSession(sessionId).isDateUnknown;
    // When: a step changes it along with something else
    store.history.record("Ort geändert", () =>
      store.updateSession(sessionId, { place: "Nordstadt", isDateUnknown: true }),
    );
    // Then
    const [step] = store.history.getChangeLog();
    expect(step!.changes).toHaveLength(1);
    expect(step!.changes[0]!.after).toMatchObject({ place: "Nordstadt" });
    expect(step!.changes[0]!.after).not.toHaveProperty("is_date_unknown");
    // When, Then
    store.history.undo();
    expect(isDateUnknown()).toBe(false);
    store.history.redo();
    expect(isDateUnknown()).toBe(true);
  });

  it("has no line in the change log when nothing else of the session changes", () => {
    const { store, source } = setup();
    store.history.record("Zeitbeleg abgeschaltet", () =>
      store.updateSession(source.sessionId, { isDateUnknown: true }),
    );
    expect(store.history.getLoggedChanges("sessions").filter(({ op }) => op === "update")).toEqual([]);
    store.history.undo();
    expect(store.getSession(source.sessionId).isDateUnknown).toBe(false);
  });
});

describe("undo and redo", () => {
  it("undoes a change and redoes it", () => {
    // Given: a project with the device “Rekorder”, no history yet
    const { store, device } = setup();
    expect(store.history.getState()).toMatchObject({ undo: null, redo: null });
    // When: the device is renamed, the step is ready to be undone
    store.history.record("Gerät umbenannt", () => store.updateDevice(device.id, { label: "Diktiergerät" }));
    expect(store.history.getState().undo).toBe("Gerät umbenannt");
    // When: undone, the old name, and the step is ready to be redone
    expect(store.history.undo()).toBe("Gerät umbenannt");
    expect(store.getDevice(device.id).label).toBe("Rekorder");
    expect(store.history.getState()).toMatchObject({ undo: null, redo: "Gerät umbenannt" });
    // When: redone, the new name again
    expect(store.history.redo()).toBe("Gerät umbenannt");
    expect(store.getDevice(device.id).label).toBe("Diktiergerät");
  });

  it("brings back deleted sources including dependent rows", () => {
    // Given: a source with one piece of time evidence
    const { store, session, source } = setup();
    // When: the source is removed, it is gone
    store.history.record("Quelle entfernt", () => store.deleteSource(source.id));
    expect(store.listSources(session.id)).toHaveLength(0);
    // When: undone, source and evidence are back
    store.history.undo();
    expect(store.listSources(session.id).map((listedSource) => listedSource.id)).toEqual([source.id]);
    expect(store.listEvidence(session.id)).toHaveLength(1);
    // When: redone and undone once more, the same holds again
    store.history.redo();
    expect(store.listSources(session.id)).toHaveLength(0);
    store.history.undo();
    expect(store.listEvidence(session.id)).toHaveLength(1);
  });

  it("names the affected rows so the UI can jump there", () => {
    // Given: a new transcript line as a step
    const { store, source } = setup();
    const line = store.history.record("Mitschrift geändert", () =>
      store.addTranscriptLine({ sourceId: source.id, atMediaMs: 12_000, speaker: "", text: "Hallo" }),
    );
    // When: undone
    store.history.undo();
    // On undo the line disappears; it is named anyway, with its old values.
    expect(store.history.getLastTouchedRows()).toEqual([
      {
        table: "transcript_lines",
        row: expect.objectContaining({ id: line.id, source_id: source.id, at_media_ms: 12_000 }),
      },
    ]);
    // When: redone, the line is named again
    store.history.redo();
    expect(store.history.getLastTouchedRows()[0]).toMatchObject({ table: "transcript_lines", row: { id: line.id } });
  });

  it("several steps in a row, a new action discards redo", () => {
    // Given: two renames A and B, B undone
    const { store, device } = setup();
    store.history.record("A", () => store.updateDevice(device.id, { label: "A" }));
    store.history.record("B", () => store.updateDevice(device.id, { label: "B" }));
    store.history.undo();
    // Then: the name is A
    expect(store.getDevice(device.id).label).toBe("A");
    // When: a new rename C follows, B can no longer be redone
    store.history.record("C", () => store.updateDevice(device.id, { label: "C" }));
    expect(store.history.getState()).toMatchObject({ undo: "C", redo: null });
    // When: undone twice, the original name
    store.history.undo();
    store.history.undo();
    expect(store.getDevice(device.id).label).toBe("Rekorder");
  });

  it("actions without a change create no step", () => {
    const { store } = setup();
    store.history.record("nichts", () => 1);
    expect(store.history.getState().undo).toBeNull();
  });

  it("changes outside a step clear the history", () => {
    // Given: a step A in the history
    const { store, device } = setup();
    store.history.record("A", () => store.updateDevice(device.id, { label: "A" }));
    // When: something writes into the project file outside a step
    store.updateDevice(device.id, { label: "von woanders" });
    // Then: the history is empty, nothing is rolled back
    expect(store.history.getState()).toMatchObject({ undo: null, redo: null });
    expect(store.history.undo()).toBeNull();
    expect(store.getDevice(device.id).label).toBe("von woanders");
  });

  it("the state of the last export does not clear the history and does not end up in the log", () => {
    // Given: a step A in the history
    const { store, device, session } = setup();
    store.history.record("A", () => store.updateDevice(device.id, { label: "A" }));
    const before = store.history.getChangeLog().length;
    // When: the state of the last export is stored
    store.saveExportRecord({
      sessionId: session.id,
      exportedAt: new Date().toISOString(),
      folder: "/out",
      files: ["a.docx"],
      durationMs: 1000,
      exportSettings: { video: false, resolve: false, mixAudio: true, realtime: true, deviceTracks: false },
      fingerprint: { version: 1, content: "x", originals: {} },
    });
    // Then: A can still be undone, without a new entry in the log, and the export state stays
    expect(store.history.getState().undo).toBe("A");
    expect(store.history.getChangeLog()).toHaveLength(before);
    expect(store.history.undo()).toBe("A");
    expect(store.getExportRecord(session.id)?.files).toEqual(["a.docx"]);
  });

  it("an error in the action leaves no step behind", () => {
    const { store, device } = setup();
    // When: the action fails after half a change
    expect(() =>
      store.history.record("kaputt", () => {
        store.updateDevice(device.id, { label: "halb" });
        throw new Error("does not work");
      }),
    ).toThrow("does not work");
    // Then: nothing has changed and no step was created
    expect(store.getDevice(device.id).label).toBe("Rekorder");
    expect(store.history.getState().undo).toBeNull();
  });

  it("reports a step the project file refuses to take as not saved, naming the step", () => {
    // Given: a project file that may only be read
    const { store, device } = setup();
    store.db.run("PRAGMA query_only = 1");
    // When: a step tries to rename the device
    const renameDevice = () =>
      store.history.record("Gerät umbenannt", () => store.updateDevice(device.id, { label: "Handy" }));
    // Then: the step fails as not saved, with its label, the file and the reason
    expect(renameDevice).toThrow(
      expect.objectContaining({
        code: "core/db/save.changeNotSaved",
        kind: "outside",
        params: { stepLabel: "Gerät umbenannt", path: ":memory:", reason: "readOnly" },
      }),
    );
    // And: nothing was kept, and there is no step to undo
    store.db.run("PRAGMA query_only = 0");
    expect(store.getDevice(device.id).label).toBe("Rekorder");
    expect(store.history.getState().undo).toBeNull();
  });

  it.each`
    sqliteCode                     | reason
    ${"SQLITE_IOERR_WRITE"}        | ${"unreachable"}
    ${"SQLITE_CANTOPEN"}           | ${"unreachable"}
    ${"SQLITE_READONLY_DBMOVED"}   | ${"unreachable"}
    ${"SQLITE_READONLY"}           | ${"readOnly"}
    ${"SQLITE_FULL"}               | ${"diskFull"}
    ${"SQLITE_BUSY"}               | ${"locked"}
    ${"SQLITE_LOCKED_SHAREDCACHE"} | ${"locked"}
  `("SQLite's $sqliteCode while writing a step is a change not saved because of $reason", ({ sqliteCode, reason }) => {
    const { store } = setup();
    const refusedWrite = () =>
      store.history.record("Notiz geändert", () => {
        throw Object.assign(new Error("refused"), { code: sqliteCode });
      });
    expect(refusedWrite).toThrow(expect.objectContaining({ params: expect.objectContaining({ reason }) }));
  });

  it("lets an error that is not about the storage through as it is", () => {
    const { store } = setup();
    const brokenRule = () =>
      store.history.record("Notiz geändert", () => {
        throw Object.assign(new Error("FOREIGN KEY constraint failed"), { code: "SQLITE_CONSTRAINT_FOREIGNKEY" });
      });
    expect(brokenRule).toThrow("FOREIGN KEY constraint failed");
  });
});

describe("reading the project as it stood before the last step", () => {
  it("sees the rows before the step and leaves data, history and change log as they are", () => {
    // Given: the device was renamed and a second recording added in one step
    const { store, device, source } = setup();
    const secondSource = store.history.record("Umgebaut", () => {
      store.updateDevice(device.id, { label: "Diktiergerät" });
      return store.addSource({
        ...source,
        id: undefined,
        fileName: "ZOOM0002.m4a",
        label: "Zweite",
        sha256: fakeSha256(2),
      });
    });
    const changeLogBefore = store.history.getChangeLog();

    // When: the project is read as it was before the step
    const before = store.history.readBeforeLastStep(() => ({
      label: store.getDevice(device.id).label,
      sourceIds: store.listSources(device.sessionId).map((listedSource) => listedSource.id),
    }));

    // Then: the old name, and only the first recording
    expect(before).toEqual({ label: "Rekorder", sourceIds: [source.id] });
    // And: the project, the history and the change log are as after the step
    expect(store.getDevice(device.id).label).toBe("Diktiergerät");
    expect(store.listSources(device.sessionId).map((listedSource) => listedSource.id)).toEqual([
      source.id,
      secondSource.id,
    ]);
    expect(store.history.getState()).toMatchObject({ undo: "Umgebaut", redo: null });
    expect(store.history.getChangeLog()).toEqual(changeLogBefore);
    // And: undo still brings back exactly the state before the step
    store.history.undo();
    expect(store.getDevice(device.id).label).toBe("Rekorder");
  });

  it("has nothing to read without a step", () => {
    const { store } = setup();
    expect(store.history.readBeforeLastStep(() => "read")).toBeNull();
  });

  it("keeps nothing that the reading itself writes", () => {
    // Given
    const { store, device } = setup();
    store.history.record("Gerät umbenannt", () => store.updateDevice(device.id, { label: "Diktiergerät" }));
    const changeLogBefore = store.history.getChangeLog();

    // When: the reading renames the device once more
    store.history.readBeforeLastStep(() => store.updateDevice(device.id, { label: "Kamera" }));

    // Then: the name, the history and the change log are as after the step
    expect(store.getDevice(device.id).label).toBe("Diktiergerät");
    expect(store.history.getState()).toMatchObject({ undo: "Gerät umbenannt", redo: null });
    expect(store.history.getChangeLog()).toEqual(changeLogBefore);
  });

  it("leaves what redo would bring back", () => {
    // Given: two renames, the second one undone
    const { store, device } = setup();
    store.history.record("Erster Name", () => store.updateDevice(device.id, { label: "Diktiergerät" }));
    store.history.record("Zweiter Name", () => store.updateDevice(device.id, { label: "Kamera" }));
    store.history.undo();

    // When: the project is read as it was before the first rename, the last step left to undo
    const labelBefore = store.history.readBeforeLastStep(() => store.getDevice(device.id).label);

    // Then
    expect(labelBefore).toBe("Rekorder");
    // And: the second rename can still be redone
    expect(store.history.getState()).toMatchObject({ undo: "Erster Name", redo: "Zweiter Name" });
    store.history.redo();
    expect(store.getDevice(device.id).label).toBe("Kamera");
  });

  it("has nothing to read once a change outside a step has cleared the history", () => {
    // Given: a step, then a change outside of any step (as when collecting)
    const { store, device } = setup();
    store.history.record("Gerät umbenannt", () => store.updateDevice(device.id, { label: "Diktiergerät" }));
    store.updateDevice(device.id, { label: "Kamera" });

    // When
    const labelBefore = store.history.readBeforeLastStep(() => store.getDevice(device.id).label);

    // Then: no step whose statements would undo more than it recorded
    expect(labelBefore).toBeNull();
    expect(store.getDevice(device.id).label).toBe("Kamera");
  });
});

describe("permanent change log", () => {
  it("records every action with values before and after", () => {
    const { store, device } = setup();
    // When: the device is renamed
    store.history.record("Gerät umbenannt", () => store.updateDevice(device.id, { label: "Diktiergerät" }));
    // Then: the step with the name before and after is in the log
    const [step] = store.history.getChangeLog();
    expect(step).toMatchObject({ label: "Gerät umbenannt" });
    // updateDevice first resets the reference clock, then everything: two rows, the last one with the new name.
    expect(step!.changes.at(-1)).toEqual({
      table: "devices",
      op: "update",
      rowKey: device.id,
      before: expect.objectContaining({ label: "Rekorder" }),
      after: expect.objectContaining({ label: "Diktiergerät" }),
    });
  });

  it("logs undo and redo as steps of their own", () => {
    const { store, device } = setup();
    // When: renamed, undone and redone
    store.history.record("Gerät umbenannt", () => store.updateDevice(device.id, { label: "Diktiergerät" }));
    store.history.undo();
    store.history.redo();
    // Then: three entries, undo with the inverted values
    expect(
      store.history
        .getChangeLog()
        .map((step) => step.label)
        .slice(0, 3),
    ).toEqual(["Wiederholt: Gerät umbenannt", "Rückgängig: Gerät umbenannt", "Gerät umbenannt"]);
    expect(
      store.history.getChangeLog()[1]!.changes.find((change) => change.before?.label !== change.after?.label),
    ).toMatchObject({
      before: { label: "Diktiergerät" },
      after: { label: "Rekorder" },
    });
  });

  it("combines changes without a label into one step and survives closing", () => {
    const folder = mkdtempSync(join(tmpdir(), "feldspur-log-"));
    const file = join(folder, "p.feldspur");
    try {
      // When: session and device are created without a step
      const store = ProjectStore.open(file);
      const session = store.addSession({ title: "Testmarkt", date: "2026-09-14", place: "", extra: {} });
      store.addDevice({ sessionId: session.id, label: "A", isReference: true });
      // Then: one entry without a label with all three rows
      const log = store.history.getChangeLog();
      expect(log).toHaveLength(1);
      expect(log[0]).toMatchObject({ label: null });
      expect(log[0]!.changes.map((change) => `${change.table}:${change.op}`)).toEqual([
        "project_meta:insert",
        "sessions:insert",
        "devices:insert",
      ]);
      // When: the project is closed and reopened, the entry is still there
      store.close();
      const again = ProjectStore.open(file);
      expect(again.history.getChangeLog()).toHaveLength(1);
      again.close();
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  it("pages to older steps with before", () => {
    // Given: three renames after creating
    const { store, device } = setup();
    for (const line of ["B", "C", "D"])
      store.history.record(`→ ${line}`, () => store.updateDevice(device.id, { label: line }));
    // When: two entries are fetched, the newest ones
    const first = store.history.getChangeLog({ limit: 2 });
    expect(first.map((step) => step.label)).toEqual(["→ D", "→ C"]);
    // When: paging on from the oldest of them, the next ones
    const more = store.history.getChangeLog({ limit: 2, before: first.at(-1)!.stepNumber });
    // At the very beginning: the creation without a label.
    expect(more.map((step) => step.label)).toEqual(["→ B", null]);
  });
});

describe("deleting a session", () => {
  /** Everything that belongs to a session, as the store returns it. */
  function takeSnapshot(store: ProjectStore, sessionId: string) {
    return {
      sessions: store.listSessions(),
      devices: store.listDevices(sessionId),
      sources: store.listSources(sessionId),
      evidence: store.listEvidence(sessionId),
      anchors: store.listAnchors(sessionId),
      diary: store.listDiaryEntries(sessionId),
      transcript: store.listTranscriptLines(sessionId),
      notes: store.listSourceNotes(sessionId),
      edits: store.listEpisodeEdits(sessionId),
      analyses: store.listAudioAnalyses(sessionId),
      exportRecord: store.getExportRecord(sessionId),
    };
  }

  function seed() {
    const { store, session, device, source } = setup();
    const cam = store.addDevice({ sessionId: session.id, label: "Kamera", isReference: false });
    const video = store.addSource({
      sessionId: session.id,
      deviceId: cam.id,
      sourceKind: "video",
      fileName: "C0001.MP4",
      originalPath: "/v",
      sizeBytes: 1,
      sha256: fakeSha256(2),
      durationMs: 60_000,
      metadata: {},
    });
    const page = store.addSource({
      sessionId: session.id,
      deviceId: null,
      sourceKind: "diary",
      fileName: "Tagebuch_S01.jpg",
      originalPath: "/t",
      sizeBytes: 1,
      sha256: fakeSha256(3),
      durationMs: null,
      metadata: {},
    });
    // SQLite sets references between sources (follow-up recording) to NULL on delete; that must come back too.
    store.updateSource(video.id, { continuesSourceId: source.id });
    store.addAnchor({
      sessionId: session.id,
      kind: "sharp-sound",
      a: { sourceId: source.id, atMediaMs: 10_000 },
      b: { sourceId: video.id, atMediaMs: 5_000 },
    });
    store.addDiaryEntry({
      sessionId: session.id,
      frames: [{ sourceId: page.id }],
      notedAtPlainDateTimeMs: getPlainDateTimeMsAt(10, 12),
      lookbackMs: 60_000,
      diaryEntryMode: "short",
      shortText: "Ankunft",
    });
    store.addTranscriptLine({ sourceId: source.id, atMediaMs: 1000, speaker: "A", text: "Hallo" });
    store.addSourceNote({ sourceId: source.id, fromMediaMs: null, toMediaMs: null, text: "nachhören", done: false });
    store.addEpisodeEdit({ sourceId: source.id, fromMediaMs: 0, toMediaMs: 1000, mode: "include" });
    store.saveAudioAnalysis({
      sourceId: source.id,
      envelope: new Uint8Array([1, 2, 3]),
      envelopeRate: 10,
      noiseFloorDb: -60,
      idle: [],
      loudInIdle: [],
      version: 1,
      analyzedAt: new Date().toISOString(),
    });
    store.saveExportRecord({
      sessionId: session.id,
      exportedAt: new Date().toISOString(),
      folder: "/out",
      files: ["a.docx"],
      durationMs: 1000,
      exportSettings: { video: false, resolve: false, mixAudio: true, realtime: true, deviceTracks: false },
      fingerprint: { version: 1, content: "x", originals: {} },
    });
    const other = store.addSession({ title: "Anderer Tag", date: "2026-09-15", place: "", extra: {} });
    return { store, session, device, other };
  }

  it("removes sources, evidence, diary and transcript; undo brings everything back", () => {
    // Given: a session with three sources, anchor, diary, transcript and analysis, plus a second session
    const { store, session, other } = seed();
    const before = takeSnapshot(store, session.id);
    expect(before.sources).toHaveLength(3);
    expect(before.anchors).toHaveLength(1);
    expect(before.analyses).toHaveLength(1);

    // When: the session is deleted, only the other one remains, without leftovers
    store.history.record("Einsatz gelöscht", () => store.deleteSession(session.id));
    expect(store.listSessions().map((listedSession) => listedSession.id)).toEqual([other.id]);
    const gone = takeSnapshot(store, session.id);
    expect(gone).toMatchObject({
      devices: [],
      sources: [],
      evidence: [],
      anchors: [],
      diary: [],
      transcript: [],
      notes: [],
      edits: [],
      analyses: [],
      exportRecord: null,
    });

    // When: undone, everything is as before
    expect(store.history.undo()).toBe("Einsatz gelöscht");
    expect(takeSnapshot(store, session.id)).toEqual(before);
    // When: redone and undone again, the same holds
    store.history.redo();
    expect(store.listSessions().map((listedSession) => listedSession.id)).toEqual([other.id]);
    store.history.undo();
    expect(takeSnapshot(store, session.id)).toEqual(before);
  });

  it("appears with every row in the change log", () => {
    const { store, session } = seed();
    // When: the session is deleted
    store.history.record("Einsatz gelöscht", () => store.deleteSession(session.id));
    // Then: the log entry names every affected table
    const step = store.history.getChangeLog({ limit: 1 })[0]!;
    expect(step.label).toBe("Einsatz gelöscht");
    expect(new Set(step.changes.map((change) => change.table))).toEqual(
      new Set([
        "sessions",
        "devices",
        "sources",
        "time_evidence",
        "sync_anchors",
        "diary_entries",
        "transcript_lines",
        "source_notes",
        "episode_edits",
      ]),
    );
  });

  it("reports an unknown session", () => {
    const { store } = setup();
    expect(() => store.deleteSession("does-not-exist")).toThrow(
      expect.objectContaining({ code: "core/db.notFound", params: { what: "session", id: "does-not-exist" } }),
    );
  });
});

function setup() {
  const store = ProjectStore.open(":memory:");
  const session = store.addSession({ title: "Testmarkt", date: "2026-09-14", place: "", extra: {} });
  const device = store.addDevice({ sessionId: session.id, label: "Rekorder", isReference: true });
  const source = store.addSource({
    sessionId: session.id,
    deviceId: device.id,
    sourceKind: "audio",
    fileName: "ZOOM0001.m4a",
    originalPath: "/x",
    sizeBytes: 1,
    sha256: fakeSha256(1),
    durationMs: 60_000,
    metadata: {},
  });
  store.addEvidence({
    sourceId: source.id,
    evidenceKind: "metadata",
    clock: "device",
    plainDateTimeMs: getPlainDateTimeMsAt(10, 15),
    uncertaintyMs: 1000,
    detail: "Metadaten",
  });
  return { store, session, device, source };
}

function fakeSha256(seedNumber: number) {
  return seedNumber.toString(16).padStart(64, "0");
}
