/**
 * Migrations of the project file (`packages/core/src/db/migrations.ts`): published stages stay unchanged (fingerprints
 * in `FROZEN`), and a file from the first state reaches today's state with its data. The comparison with the Drizzle
 * schema is done by `packages/core/test/schema.test.ts`.
 */
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { getPlacedFiles, ProjectStore, resolveTimeline, SCHEMA_VERSION } from "../src/index.ts";
import { MIGRATIONS } from "../src/db/migrations.ts";
import { getScanAndDiaryPageLabel, getLabelledScan, getLabelledScanPages } from "../src/diary-page-labels.ts";
import { createPlainDateTimeMs, isDateUnknown } from "../src/time.ts";

/**
 * Fingerprints of the migrations that are already part of published versions. Project files live in research archives
 * for years: a changed old stage would never run there again, and new and old files would silently diverge. New stages
 * are appended and added here with their fingerprint.
 */
const FROZEN = [
  "e84dc508c52e309e",
  "da56e793aead2bf9",
  "9b9faa07c03b728e",
  "a5d31093e0c3eba7",
  "1882bf7742bf4cbb",
  "b07f546b7b242ae2",
  "eccf2acce3ca0ef0",
  "1ebcfaec2c7f4587",
  "e971ebf306e75bc9",
  "166b3c465ddbc930",
  "c529469ad1dc57dd",
  "86ea8cba669fe232",
  "a9fa8a15a86af0b7",
  "1079975c2a49d14b",
  "4be265cdc492802f",
];

let folder: string;
let file: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "feldspur-migrations-"));
  file = join(folder, "Alt.feldspur");
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

describe("migrations of the project file", () => {
  it("do not change a stage that is already published, and only append new ones", () => {
    const now = MIGRATIONS.map(getFingerprint);
    expect(now.slice(0, FROZEN.length)).toEqual(FROZEN);
    // A new stage? Add its fingerprint above once it is part of a release.
    expect(now.length).toBeGreaterThanOrEqual(FROZEN.length);
  });

  it("lift a file from the first state with all data to today's", () => {
    // Given: a project file from the first version with a made-up session
    const db = new Database(file);
    db.exec(MIGRATIONS[0]!);
    db.pragma("user_version = 1");
    db.exec(`
      INSERT INTO project_meta (key, value) VALUES ('name', 'Alt');
      INSERT INTO sessions (id, title, date, place, time_zone, diary_lookback_ms)
        VALUES ('s1', 'Wochenmarkt', '2026-09-14', 'Marktplatz', 'Europe/Berlin', 600000);
      INSERT INTO devices (id, session_id, label, is_reference, offset_basis)
        VALUES ('d1', 's1', 'Rekorder', 1, 'reference');
      INSERT INTO sources (id, session_id, device_id, label, kind, original_path, file_name, size_bytes, sha256,
          duration_ms, imported_at)
        VALUES ('q1', 's1', 'd1', 'A1', 'audio', '/roh/ZOOM0001.WAV', 'ZOOM0001.WAV', 1000, '${"1".repeat(64)}',
          600000, '2026-09-14T12:00:00.000Z'),
          ('q2', 's1', 'd1', 'A2', 'audio', '/roh/ZOOM0002.WAV', 'ZOOM0002.WAV', 1000, '${"2".repeat(64)}',
          600000, '2026-09-14T12:00:00.000Z');
      INSERT INTO time_evidence (id, source_id, kind, clock, local_ms, uncertainty_ms, detail)
        VALUES ('e1', 'q1', 'metadata', 'device', ${Date.UTC(2026, 8, 14, 8, 0)}, 1000, 'Aufnahmebeginn');
      INSERT INTO sync_anchors (id, session_id, kind, a_source_id, a_at_media_ms, b_source_id, b_at_media_ms,
          uncertainty_ms)
        VALUES ('k1', 's1', 'clap', 'q1', 1000, 'q2', 2000, 40);
      INSERT INTO diary_entries (id, session_id, short_text) VALUES ('t1', 's1', 'Ankunft am Stand');
    `);
    db.close();

    // When: Feldspur opens it and catches up on all stages
    const store = ProjectStore.open(file);
    try {
      // Then: the file is in today's state, and everything can be read as before
      const db2 = new Database(file, { readonly: true });
      expect(db2.pragma("user_version", { simple: true })).toBe(SCHEMA_VERSION);
      db2.close();
      expect(store.listSessions().map((session) => session.title)).toEqual(["Wochenmarkt"]);
      expect(store.listDevices("s1").map((device) => device.label)).toEqual(["Rekorder"]);
      expect(store.listSources("s1").map((source) => source.fileName)).toEqual(["ZOOM0001.WAV", "ZOOM0002.WAV"]);
      expect(store.listEvidence("s1").map((evidence) => evidence.detail)).toEqual(["Aufnahmebeginn"]);
      expect(store.listAnchors("s1").map((anchor) => anchor.id)).toEqual(["k1"]);
      expect(store.listDiaryEntries("s1").map((diaryEntry) => diaryEntry.shortText)).toEqual(["Ankunft am Stand"]);
    } finally {
      store.close();
    }
  });

  it("carry every value over when columns and keys get the names of the code (stage 19)", () => {
    // Given: a project file at stage 18 with a time evidence, a follow-up recording, a framed diary entry and entries
    // in the change log that still use the old names
    const db = new Database(file);
    for (let stage = 0; stage < 18; stage++) db.exec(MIGRATIONS[stage]!);
    db.pragma("user_version = 18");
    const evidencePlainDateTimeMs = createPlainDateTimeMs(2026, 9, 14, 8, 0, 0) + 500;
    // The same moment as a UTC timestamp: 08:00:00.5 in Berlin in September is 06:00:00.5 UTC.
    const evidenceEpochMs = Date.UTC(2026, 8, 14, 6, 0, 0, 500);
    const notedAtPlainDateTimeMs = createPlainDateTimeMs(2026, 9, 14, 8, 5, 0);
    const oldRegions = JSON.stringify([
      { sourceId: "page", page: 0, x: 0.1, y: 0.2, w: 0.30000000000000004, h: 0.25, pageNo: 7 },
      { sourceId: "page", page: 1, x: 0, y: 0 },
    ]);
    const insertLog = db.prepare(
      "INSERT INTO change_log (at, step, label, tbl, op, row_key, before, after) VALUES (?, 1, 'Test', ?, ?, ?, ?, ?)",
    );
    db.exec(`
      INSERT INTO project_meta (key, value) VALUES ('name', 'Alt');
      INSERT INTO sessions (id, title, date, place, time_zone, diary_lookback_ms)
        VALUES ('s1', 'Wochenmarkt', '2026-09-14', 'Marktplatz', 'Europe/Berlin', 600000);
      INSERT INTO devices (id, session_id, label) VALUES ('d1', 's1', 'Rekorder');
      INSERT INTO sources (id, session_id, device_id, label, kind, original_path, file_name, size_bytes, sha256,
          duration_ms, imported_at)
        VALUES ('q1', 's1', 'd1', 'A-01', 'audio', '/raw/1.WAV', '1.WAV', 1, '${"1".repeat(64)}', 600000,
          '2026-09-14T12:00:00.000Z'),
          ('q2', 's1', 'd1', 'A-02', 'audio', '/raw/2.WAV', '2.WAV', 1, '${"2".repeat(64)}', 600000,
          '2026-09-14T12:00:00.000Z'),
          ('page', 's1', 'd1', 'T-01', 'diary', '/raw/S1.jpg', 'S1.jpg', 1, '${"3".repeat(64)}', NULL,
          '2026-09-14T12:00:00.000Z');
      UPDATE sources SET follows = 'q1' WHERE id = 'q2';
      INSERT INTO time_evidence (id, source_id, kind, clock, local_ms, utc_ms, uncertainty_ms, detail)
        VALUES ('e1', 'q1', 'metadata', 'device', ${evidencePlainDateTimeMs}, ${evidenceEpochMs},
          1000, 'Aufnahmebeginn');
      INSERT INTO transcript_lines (id, source_id, at_ms, text) VALUES ('l1', 'q1', 61000, 'Guten Morgen');
      INSERT INTO source_notes (id, source_id, from_ms, to_ms, text, created_at)
        VALUES ('n1', 'q1', 120000, 180000, 'noch abtippen', '2026-09-14T12:00:00.000Z');
      INSERT INTO episode_edits (id, source_id, from_ms, to_ms, mode, created_at)
        VALUES ('x1', 'q1', 300000, 360000, 'exclude', '2026-09-14T12:00:00.000Z');
      INSERT INTO audio_analysis (source_id, envelope, envelope_rate, noise_floor_db, idle, loud_in_idle, version,
          analyzed_at)
        VALUES ('q1', x'0102', 10, -60, '[{"startMs":60000,"endMs":660000},{"startMs":700000,"endMs":800000}]',
          '[{"atMs":300000,"aboveFloorDb":18}]', 1, '2026-09-14T12:00:00.000Z');
    `);
    db.prepare("INSERT INTO diary_entries (id, session_id, regions, noted_at_ms) VALUES ('t1', 's1', ?, ?)").run(
      oldRegions,
      notedAtPlainDateTimeMs,
    );
    insertLog.run(
      "2026-09-14T12:00:00.000Z",
      "time_evidence",
      "update",
      "e1",
      '{"local_ms":1,"utc_ms":null,"detail":"a"}',
      `{"local_ms":${evidencePlainDateTimeMs},"utc_ms":5,"detail":"a"}`,
    );
    insertLog.run("2026-09-14T12:00:01.000Z", "sources", "update", "q2", '{"follows":null}', '{"follows":"q1"}');
    insertLog.run(
      "2026-09-14T12:00:02.000Z",
      "diary_entries",
      "insert",
      "t1",
      null,
      JSON.stringify({ regions: oldRegions, noted_at_ms: notedAtPlainDateTimeMs }),
    );
    insertLog.run(
      "2026-09-14T12:00:02.500Z",
      "source_notes",
      "update",
      "n1",
      '{"from_ms":1,"to_ms":2}',
      '{"from_ms":120000,"to_ms":180000}',
    );
    // A key named like an old one in another table stays as it is.
    insertLog.run("2026-09-14T12:00:03.000Z", "devices", "update", "d1", '{"follows":"x"}', '{"follows":"y"}');
    db.close();

    // When: Feldspur opens it
    const store = ProjectStore.open(file);
    try {
      // Then: every value arrives under its new name
      expect(store.listEvidence("s1")[0]).toMatchObject({
        plainDateTimeMs: evidencePlainDateTimeMs,
        epochMs: evidenceEpochMs,
      });
      expect(store.getSource("q2").continuesSourceId).toBe("q1");
      const diaryEntry = store.getDiaryEntry("t1");
      expect(diaryEntry.notedAtPlainDateTimeMs).toBe(notedAtPlainDateTimeMs);
      // (the scan page is called `scanPageIndex` since stage 26)
      expect(diaryEntry.frames).toEqual([
        {
          sourceId: "page",
          scanPageIndex: 0,
          x: 0.1,
          y: 0.2,
          width: 0.30000000000000004,
          height: 0.25,
          diaryPageNumber: 7,
        },
        { sourceId: "page", scanPageIndex: 1, x: 0, y: 0, width: 1, height: 1 },
      ]);
      expect(store.listTranscriptLines("s1").map((line) => line.atMediaMs)).toEqual([61000]);
      expect(store.getSourceNote("n1")).toMatchObject({ fromMediaMs: 120000, toMediaMs: 180000 });
      expect(store.listEpisodeEdits("s1")).toMatchObject([{ fromMediaMs: 300000, toMediaMs: 360000 }]);
      expect(store.listAudioAnalyses("s1")).toMatchObject([
        {
          idle: [
            { startMediaMs: 60000, endMediaMs: 660000 },
            { startMediaMs: 700000, endMediaMs: 800000 },
          ],
          loudInIdle: [{ atMediaMs: 300000, aboveFloorDb: 18 }],
        },
      ]);
      // And: the change log uses the same names, with the same values
      const changes = store.history
        .getChangeLog()
        .flatMap((step) => step.changes)
        .filter((change) => change.table !== "project_meta");
      expect(changes.map(({ table, before, after }) => ({ table, before, after }))).toEqual([
        {
          table: "time_evidence",
          before: { detail: "a", plain_date_time_ms: 1, epoch_ms: null },
          after: { detail: "a", plain_date_time_ms: evidencePlainDateTimeMs, epoch_ms: 5 },
        },
        { table: "sources", before: { continues_source_id: null }, after: { continues_source_id: "q1" } },
        {
          table: "diary_entries",
          before: null,
          after: {
            frames: JSON.stringify([
              {
                sourceId: "page",
                x: 0.1,
                y: 0.2,
                width: 0.30000000000000004,
                height: 0.25,
                scanPageIndex: 0,
                diaryPageNumber: 7,
              },
              { sourceId: "page", x: 0, y: 0, scanPageIndex: 1 },
            ]),
            noted_at_plain_date_time_ms: notedAtPlainDateTimeMs,
          },
        },
        {
          table: "source_notes",
          before: { from_media_ms: 1, to_media_ms: 2 },
          after: { from_media_ms: 120000, to_media_ms: 180000 },
        },
        { table: "devices", before: { follows: "x" }, after: { follows: "y" } },
      ]);
      // And: new changes are logged under the new names
      store.history.record("Zeit geändert", () => store.updateEvidenceTime("e1", evidencePlainDateTimeMs + 1000));
      expect(store.history.getChangeLog()[0]!.changes[0]!.after).toMatchObject({
        plain_date_time_ms: evidencePlainDateTimeMs + 1000,
      });
    } finally {
      store.close();
    }
  });

  it("carry the volume setting over when its columns are named “volume” (stage 20)", () => {
    // Given: a project file at stage 19 with a recording set by hand, and its change in the log under the old names
    const db = new Database(file);
    for (let stage = 0; stage < 19; stage++) db.exec(MIGRATIONS[stage]!);
    db.pragma("user_version = 19");
    db.exec(`
      INSERT INTO project_meta (key, value) VALUES ('name', 'Alt');
      INSERT INTO sessions (id, title, date, place, time_zone, diary_lookback_ms)
        VALUES ('s1', 'Wochenmarkt', '2026-09-14', 'Marktplatz', 'Europe/Berlin', 600000);
      INSERT INTO devices (id, session_id, label) VALUES ('d1', 's1', 'Rekorder');
      INSERT INTO sources (id, session_id, device_id, label, kind, original_path, file_name, size_bytes, sha256,
          duration_ms, imported_at, level_mode, level_gain_db, level_compress)
        VALUES ('q1', 's1', 'd1', 'A-01', 'audio', '/raw/1.WAV', '1.WAV', 1, '${"1".repeat(64)}', 600000,
          '2026-09-14T12:00:00.000Z', 'manual', 7.5, 0);
    `);
    const insertLog = db.prepare(
      "INSERT INTO change_log (at, step, label, table_name, op, row_key, before, after) VALUES (?, 1, 'Test', ?, ?, ?, ?, ?)",
    );
    insertLog.run(
      "2026-09-14T12:00:00.000Z",
      "sources",
      "update",
      "q1",
      '{"level_mode":"auto","level_gain_db":0,"level_compress":1}',
      '{"level_mode":"manual","level_gain_db":7.5,"level_compress":0}',
    );
    // A key named like an old one in another table stays as it is.
    insertLog.run("2026-09-14T12:00:01.000Z", "devices", "update", "d1", '{"level_mode":"x"}', '{"level_mode":"y"}');
    // A whole row, as an import logs it: nothing before, the other fields stay beside the renamed ones.
    insertLog.run(
      "2026-09-14T12:00:02.000Z",
      "sources",
      "insert",
      "q2",
      null,
      '{"label":"A-02","level_mode":"off","level_gain_db":-3,"level_compress":1}',
    );
    db.close();

    // When: Feldspur opens it
    const store = ProjectStore.open(file);
    try {
      // Then: the setting arrives under its new names
      expect(store.getSource("q1")).toMatchObject({
        volumeMode: "manual",
        volumeManualGainDb: 7.5,
        isVolumeCompressed: false,
      });
      // And: the change log uses the same names, with the same values
      const changes = store.history
        .getChangeLog()
        .flatMap((step) => step.changes)
        .filter((change) => change.table !== "project_meta");
      expect(changes.map(({ table, before, after }) => ({ table, before, after }))).toEqual([
        {
          table: "sources",
          before: { volume_mode: "auto", volume_manual_gain_db: 0, is_volume_compressed: 1 },
          after: { volume_mode: "manual", volume_manual_gain_db: 7.5, is_volume_compressed: 0 },
        },
        { table: "devices", before: { level_mode: "x" }, after: { level_mode: "y" } },
        {
          table: "sources",
          before: null,
          after: { label: "A-02", volume_mode: "off", volume_manual_gain_db: -3, is_volume_compressed: 1 },
        },
      ]);
      // And: new changes are logged under the new names
      store.history.record("Lautstärke geändert", () => store.updateSource("q1", { volumeMode: "off" }));
      expect(store.history.getChangeLog()[0]!.changes[0]!.after).toMatchObject({ volume_mode: "off" });
    } finally {
      store.close();
    }
  });

  it("carry reference times over when their clock is named “reference” instead of “true” (stage 22)", () => {
    // Given: a project file at stage 21 with a time entered by hand, one read off the device, and both in the change
    // log
    const db = new Database(file);
    for (let stage = 0; stage < 21; stage++) db.exec(MIGRATIONS[stage]!);
    db.pragma("user_version = 21");
    const plainDateTimeMs = createPlainDateTimeMs(2026, 9, 14, 8, 0, 0);
    db.exec(`
      INSERT INTO project_meta (key, value) VALUES ('name', 'Alt');
      INSERT INTO sessions (id, title, date, place, time_zone, diary_lookback_ms)
        VALUES ('s1', 'Wochenmarkt', '2026-09-14', 'Marktplatz', 'Europe/Berlin', 600000);
      INSERT INTO devices (id, session_id, label) VALUES ('d1', 's1', 'Rekorder');
      INSERT INTO sources (id, session_id, device_id, label, kind, original_path, file_name, size_bytes, sha256,
          duration_ms, imported_at)
        VALUES ('q1', 's1', 'd1', 'A-01', 'audio', '/raw/1.WAV', '1.WAV', 1, '${"1".repeat(64)}', 600000,
          '2026-09-14T12:00:00.000Z');
      INSERT INTO time_evidence (id, source_id, kind, clock, plain_date_time_ms, uncertainty_ms, detail)
        VALUES ('typed', 'q1', 'manual', 'true', ${plainDateTimeMs}, 1000, 'Von Hand'),
          ('read', 'q1', 'metadata', 'device', ${plainDateTimeMs}, 1000, 'Aufnahmebeginn');
    `);
    const insertLog = db.prepare(
      "INSERT INTO change_log (at, step, label, table_name, op, row_key, before, after) VALUES (?, 1, 'Test', ?, ?, ?, ?, ?)",
    );
    insertLog.run(
      "2026-09-14T12:00:00.000Z",
      "time_evidence",
      "insert",
      "typed",
      null,
      '{"clock":"true","raw":"10:00"}',
    );
    insertLog.run("2026-09-14T12:00:01.000Z", "time_evidence", "delete", "old", '{"clock":"true"}', null);
    insertLog.run("2026-09-14T12:00:02.000Z", "time_evidence", "insert", "read", null, '{"clock":"device"}');
    // A key named like it in another table stays as it is.
    insertLog.run("2026-09-14T12:00:03.000Z", "devices", "update", "d1", '{"clock":"true"}', '{"clock":"true"}');
    db.close();

    // When: Feldspur opens it
    const store = ProjectStore.open(file);
    try {
      // Then: the time entered by hand is reference time, the one read off the device stays on the device clock
      expect(store.listEvidence("s1").map(({ id, clock }) => ({ id, clock }))).toEqual([
        { id: "typed", clock: "reference" },
        { id: "read", clock: "device" },
      ]);
      // And: the change log has the new value for time evidence only, so undoing writes back a value that is valid
      const changes = store.history
        .getChangeLog()
        .flatMap((step) => step.changes)
        .filter((change) => change.table !== "project_meta");
      expect(changes.map(({ table, before, after }) => ({ table, before, after }))).toEqual([
        { table: "time_evidence", before: null, after: { clock: "reference", raw: "10:00" } },
        { table: "time_evidence", before: { clock: "reference" }, after: null },
        { table: "time_evidence", before: null, after: { clock: "device" } },
        { table: "devices", before: { clock: "true" }, after: { clock: "true" } },
      ]);
    } finally {
      store.close();
    }
  });

  it("keep the sentence stored in an anchor's note and give older anchors no clap count (stage 23)", () => {
    // Given: a project file at stage 22 with an accepted clap anchor whose note holds the sentence the analysis wrote
    const db = new Database(file);
    for (let stage = 0; stage < 22; stage++) db.exec(MIGRATIONS[stage]!);
    db.pragma("user_version = 22");
    db.exec(`
      INSERT INTO project_meta (key, value) VALUES ('name', 'Alt');
      INSERT INTO sessions (id, title, date, place, time_zone, diary_lookback_ms)
        VALUES ('s1', 'Wochenmarkt', '2026-09-14', 'Marktplatz', 'Europe/Berlin', 600000);
      INSERT INTO sources (id, session_id, label, kind, original_path, file_name, size_bytes, sha256, duration_ms,
          imported_at)
        VALUES ('q1', 's1', 'A-01', 'audio', '/raw/1.WAV', '1.WAV', 1, '${"1".repeat(64)}', 600000,
          '2026-09-14T12:00:00.000Z'),
          ('q2', 's1', 'V-01', 'video', '/raw/2.MP4', '2.MP4', 1, '${"2".repeat(64)}', 600000,
          '2026-09-14T12:00:00.000Z');
      INSERT INTO sync_anchors (id, session_id, kind, a_source_id, a_at_media_ms, b_source_id, b_at_media_ms,
          uncertainty_ms, note, proposed, confidence)
        VALUES ('k1', 's1', 'clap', 'q1', 1000, 'q2', 2000, 20, '3 Klatscher passen zusammen', 0, 0.9);
    `);
    db.close();

    // When: Feldspur opens it
    const store = ProjectStore.open(file);
    try {
      // Then: the anchor keeps the sentence in its note and has no count
      expect(
        store.listAnchors("s1").map(({ id, note, matchingSharpSoundCount }) => ({ id, note, matchingSharpSoundCount })),
      ).toEqual([{ id: "k1", note: "3 Klatscher passen zusammen", matchingSharpSoundCount: null }]);
    } finally {
      store.close();
    }
  });

  it("keep the dates of existing sessions as set by hand when a date can follow the material (stage 25)", () => {
    // Given: a project file at stage 24 with a session dated by hand and a recording on another day
    const db = new Database(file);
    for (let stage = 0; stage < 24; stage++) db.exec(MIGRATIONS[stage]!);
    db.pragma("user_version = 24");
    db.exec(`
      INSERT INTO project_meta (key, value) VALUES ('name', 'Alt');
      INSERT INTO sessions (id, title, date, place, time_zone, diary_lookback_ms)
        VALUES ('s1', 'Wochenmarkt', '2026-09-14', 'Marktplatz', 'Europe/Berlin', 600000);
      INSERT INTO devices (id, session_id, label) VALUES ('d1', 's1', 'Rekorder');
      INSERT INTO sources (id, session_id, device_id, label, kind, original_path, file_name, size_bytes, sha256,
          duration_ms, imported_at)
        VALUES ('q1', 's1', 'd1', 'A-01', 'audio', '/raw/1.WAV', '1.WAV', 1, '${"1".repeat(64)}', 600000,
          '2026-09-14T12:00:00.000Z');
      INSERT INTO time_evidence (id, source_id, kind, clock, plain_date_time_ms, uncertainty_ms, detail)
        VALUES ('read', 'q1', 'metadata', 'device', ${createPlainDateTimeMs(2026, 9, 13, 8, 0, 0)}, 1000, 'Aufnahmebeginn');
    `);
    db.close();

    // When: Feldspur opens it
    const store = ProjectStore.open(file);
    try {
      // Then: the session is treated as dated by hand and keeps its date, though its recording is a day earlier
      expect(store.getSession("s1")).toMatchObject({ date: "2026-09-14", isDateFollowingMaterial: false });
    } finally {
      store.close();
    }
  });

  it("move the page numbering of diary scans to their first scan page and drop it from the sources (stage 26)", () => {
    // Given: a project file at stage 25 with a counted scan, a counted double page, a double page without numbering and
    // a scan without anything, an entry with frames on two scan pages, and changes of the numbering and of the frames
    // in the change log
    const db = new Database(file);
    for (let stage = 0; stage < 25; stage++) db.exec(MIGRATIONS[stage]!);
    db.pragma("user_version = 25");
    const insertScan = (id: string, label: string, firstPage: number | null, pageSpread: number) =>
      `('${id}', 's1', 'd1', '${label}', 'diary', '/raw/${id}.pdf', '${id}.pdf', 1, '${id.at(-1)!.repeat(64)}',
        NULL, '2026-09-14T12:00:00.000Z', ${firstPage ?? "NULL"}, ${pageSpread})`;
    db.exec(`
      INSERT INTO project_meta (key, value) VALUES ('name', 'Alt');
      INSERT INTO sessions (id, title, date, place, time_zone, diary_lookback_ms)
        VALUES ('s1', 'Wochenmarkt', '2026-09-14', 'Marktplatz', 'Europe/Berlin', 600000);
      INSERT INTO devices (id, session_id, label) VALUES ('d1', 's1', 'Tagebuch');
      INSERT INTO sources (id, session_id, device_id, label, kind, original_path, file_name, size_bytes, sha256,
          duration_ms, imported_at, first_page, page_spread)
        VALUES ${insertScan("q1", "T-01", 4, 0)}, ${insertScan("q2", "T-02", 6, 1)}, ${insertScan("q3", "T-03", null, 1)},
          ${insertScan("q4", "T-04", null, 0)};
      INSERT INTO diary_entries (id, session_id, short_text) VALUES ('t1', 's1', 'Ankunft am Stand');
    `);
    const oldRegions = JSON.stringify([
      { sourceId: "q1", page: 0, x: 0.1, y: 0.2, width: 0.3, height: 0.25 },
      { sourceId: "q1", page: 2, x: 0, y: 0, width: 1, height: 1, pageNo: 7 },
    ]);
    db.prepare("INSERT INTO diary_entries (id, session_id, regions) VALUES ('t2', 's1', ?)").run(oldRegions);
    const insertLog = db.prepare(
      "INSERT INTO change_log (at, step, label, table_name, op, row_key, before, after) VALUES (?, 1, 'Test', ?, ?, ?, ?, ?)",
    );
    insertLog.run(
      "2026-09-14T12:00:00.000Z",
      "sources",
      "update",
      "q2",
      '{"label":"T-02","first_page":null,"page_spread":0}',
      '{"label":"T-02","first_page":6,"page_spread":1}',
    );
    insertLog.run(
      "2026-09-14T12:00:01.000Z",
      "diary_entries",
      "update",
      "t2",
      JSON.stringify({ regions: JSON.stringify([{ sourceId: "q1", page: 1, x: 0, y: 0, width: 1, height: 1 }]) }),
      JSON.stringify({ regions: oldRegions }),
    );
    db.close();

    // When: Feldspur opens it
    const store = ProjectStore.open(file);
    try {
      // Then: each counted scan has its label on the first scan page, a double page as a range
      expect(store.listScanPages("s1")).toEqual([
        {
          sourceId: "q1",
          scanPageIndex: 0,
          ownDiaryPageLabel: "4",
          isScanSpread: false,
          hasNoDiaryEntry: false,
          rotationDegrees: 0,
        },
        {
          sourceId: "q2",
          scanPageIndex: 0,
          ownDiaryPageLabel: "6–7",
          isScanSpread: true,
          hasNoDiaryEntry: false,
          rotationDegrees: 0,
        },
        {
          sourceId: "q3",
          scanPageIndex: 0,
          ownDiaryPageLabel: null,
          isScanSpread: true,
          hasNoDiaryEntry: false,
          rotationDegrees: 0,
        },
      ]);
      // And: the sources no longer have the columns
      expect(store.getSource("q2")).not.toHaveProperty("firstPage");
      const db2 = new Database(file, { readonly: true });
      const columnNames = (db2.prepare("PRAGMA table_info(sources)").all() as { name: string }[]).map(
        (column) => column.name,
      );
      db2.close();
      expect(columnNames).not.toContain("first_page");
      expect(columnNames).not.toContain("page_spread");
      const db3 = new Database(file, { readonly: true });
      const diaryEntryColumnNames = (db3.prepare("PRAGMA table_info(diary_entries)").all() as { name: string }[]).map(
        (column) => column.name,
      );
      db3.close();
      expect(diaryEntryColumnNames).toContain("frames");
      expect(diaryEntryColumnNames).not.toContain("regions");
      // And: the change log keeps the rest of the row without the numbering
      const changes = store.history
        .getChangeLog()
        .flatMap((step) => step.changes)
        .filter((change) => change.table !== "project_meta");
      expect(changes.map(({ table, before, after }) => ({ table, before, after }))).toEqual([
        { table: "sources", before: { label: "T-02" }, after: { label: "T-02" } },
        {
          table: "diary_entries",
          before: {
            frames: JSON.stringify([{ sourceId: "q1", x: 0, y: 0, width: 1, height: 1, scanPageIndex: 1 }]),
          },
          after: {
            frames: JSON.stringify([
              { sourceId: "q1", x: 0.1, y: 0.2, width: 0.3, height: 0.25, scanPageIndex: 0 },
              { sourceId: "q1", x: 0, y: 0, width: 1, height: 1, scanPageIndex: 2, diaryPageNumber: 7 },
            ]),
          },
        },
      ]);
      // And: the frames of the entry are in the column `frames` and name their scan page `scanPageIndex` and their page
      // number `diaryPageNumber`, with the same values
      expect(store.getDiaryEntry("t2").frames).toEqual([
        { sourceId: "q1", scanPageIndex: 0, x: 0.1, y: 0.2, width: 0.3, height: 0.25 },
        { sourceId: "q1", scanPageIndex: 2, x: 0, y: 0, width: 1, height: 1, diaryPageNumber: 7 },
      ]);
      // And: diary entries are entries with a time of their own, not confirmed to end on their page
      expect(store.getDiaryEntry("t1")).toMatchObject({ marginNoteOfDiaryEntryId: null, isEndConfirmed: false });
      // And: no PDF page count is known yet
      expect(store.getScanPageCounts("s1")).toEqual(new Map());
    } finally {
      store.close();
    }
  });

  it("count diary entries with text as typed up and existing transcript lines as read (stage 27)", () => {
    // Given: a project file at stage 26 with entries of every form, with and without text, and a transcript line
    const db = new Database(file);
    for (let stage = 0; stage < 26; stage++) db.exec(MIGRATIONS[stage]!);
    db.pragma("user_version = 26");
    db.exec(`
      INSERT INTO project_meta (key, value) VALUES ('name', 'Alt');
      INSERT INTO sessions (id, title, date, place, time_zone, diary_lookback_ms)
        VALUES ('s1', 'Wochenmarkt', '2026-09-14', 'Marktplatz', 'Europe/Berlin', 600000);
      INSERT INTO devices (id, session_id, label) VALUES ('d1', 's1', 'Rekorder');
      INSERT INTO sources (id, session_id, device_id, label, kind, original_path, file_name, size_bytes, sha256,
          duration_ms, imported_at)
        VALUES ('q1', 's1', 'd1', 'A-01', 'audio', '/raw/1.WAV', '1.WAV', 1, '${"1".repeat(64)}', 600000,
          '2026-09-14T12:00:00.000Z');
      INSERT INTO transcript_lines (id, source_id, at_media_ms, text) VALUES ('l1', 'q1', 61000, 'Guten Morgen');
      INSERT INTO diary_entries (id, session_id, mode, short_text, full_text) VALUES
        ('short', 's1', 'short', 'Ankunft', ''),
        ('shortEmpty', 's1', 'short', ' ' || char(10), 'Ankunft am Stand'),
        ('full', 's1', 'full', '', 'Ankunft am Stand'),
        ('fullEmpty', 's1', 'full', 'Ankunft', ''),
        ('scan', 's1', 'scan', 'Ankunft', '');
    `);
    db.close();

    // When: Feldspur opens it
    const store = ProjectStore.open(file);
    try {
      // Then: only the entries whose chosen form has text count as typed up
      expect(
        store
          .listDiaryEntries("s1")
          .filter((diaryEntry) => diaryEntry.isTranscribed)
          .map((diaryEntry) => diaryEntry.id)
          .toSorted(),
      ).toEqual(["full", "short"]);
      // And: the line counts as read
      expect(store.getTranscriptLine("l1").isUnreadImport).toBe(false);
    } finally {
      store.close();
    }
  });

  it("keep the further images of a page with their main image when the column is named after it (stage 29)", () => {
    // Given: a project file at stage 28 with a page of two images, and the joining of the two in the log
    const db = new Database(file);
    for (let stage = 0; stage < 28; stage++) db.exec(MIGRATIONS[stage]!);
    db.pragma("user_version = 28");
    db.exec(`
      INSERT INTO project_meta (key, value) VALUES ('name', 'Alt');
      INSERT INTO sessions (id, title, date, place, time_zone, diary_lookback_ms)
        VALUES ('s1', 'Wochenmarkt', '2026-09-14', 'Marktplatz', 'Europe/Berlin', 600000);
      INSERT INTO devices (id, session_id, label) VALUES ('d1', 's1', 'Tagebuch');
      INSERT INTO sources (id, session_id, device_id, label, kind, original_path, file_name, size_bytes, sha256,
          imported_at, part_of)
        VALUES ('q1', 's1', 'd1', 'T-01', 'diary', '/raw/1.jpg', '1.jpg', 1, '${"1".repeat(64)}',
          '2026-09-14T12:00:00.000Z', NULL),
          ('q2', 's1', 'd1', 'T-02', 'diary', '/raw/2.jpg', '2.jpg', 1, '${"2".repeat(64)}',
          '2026-09-14T12:00:00.000Z', 'q1');
    `);
    const insertLog = db.prepare(
      "INSERT INTO change_log (at, step, label, table_name, op, row_key, before, after) VALUES (?, 1, 'Test', ?, ?, ?, ?, ?)",
    );
    insertLog.run("2026-09-14T12:00:00.000Z", "sources", "update", "q2", '{"part_of":null}', '{"part_of":"q1"}');
    // A key of the same name in another table stays as it is.
    insertLog.run("2026-09-14T12:00:01.000Z", "devices", "update", "d1", '{"part_of":"x"}', '{"part_of":"y"}');
    db.close();

    // When: Feldspur opens it
    const store = ProjectStore.open(file);
    try {
      // Then: the further image still belongs to its main image
      expect(store.listSources("s1").map(({ id, mainImageId }) => [id, mainImageId])).toEqual([
        ["q1", null],
        ["q2", "q1"],
      ]);
      // And: the change log uses the new name with the same values, also where nothing was set before
      const changes = store.history
        .getChangeLog()
        .flatMap((step) => step.changes)
        .filter((change) => change.table !== "project_meta");
      expect(changes.map(({ table, before, after }) => ({ table, before, after }))).toEqual([
        { table: "sources", before: { main_image_id: null }, after: { main_image_id: "q1" } },
        { table: "devices", before: { part_of: "x" }, after: { part_of: "y" } },
      ]);
      // And: removing the main image still leaves the further image standing for itself
      store.deleteSource("q1");
      expect(store.getSource("q2").mainImageId).toBeNull();
    } finally {
      store.close();
    }
  });

  it("bring diary scans and diary entries of a v0.5 project over with the same diary page labels and noted-at times", () => {
    // Given: a project file as v0.5 wrote it (stage 16): a PDF scan of double pages counted from 6, an image scan
    // counted from 4, an entry with its noted-at time (in v0.5 called “Randnotiz”) on the right half of the second PDF
    // page, and a context entry
    const db = new Database(file);
    for (let stage = 0; stage < 16; stage++) db.exec(MIGRATIONS[stage]!);
    db.pragma("user_version = 16");
    const notedAtMs = createPlainDateTimeMs(2026, 9, 14, 10, 23, 0);
    db.exec(`
      INSERT INTO project_meta (key, value) VALUES ('name', 'Alt');
      INSERT INTO sessions (id, title, date, place, time_zone, diary_lookback_ms)
        VALUES ('s1', 'Wochenmarkt', '2026-09-14', 'Marktplatz', 'Europe/Berlin', 600000);
      INSERT INTO devices (id, session_id, label) VALUES ('d1', 's1', 'Tagebuch');
      INSERT INTO sources (id, session_id, device_id, label, kind, original_path, file_name, size_bytes, sha256,
          imported_at, first_page, page_spread)
        VALUES ('q1', 's1', 'd1', 'T-01', 'diary', '/raw/Heft.pdf', 'Heft.pdf', 1, '${"1".repeat(64)}',
          '2026-09-14T12:00:00.000Z', 6, 1),
          ('q2', 's1', 'd1', 'T-02', 'diary', '/raw/Blatt.jpg', 'Blatt.jpg', 1, '${"2".repeat(64)}',
          '2026-09-14T12:00:00.000Z', 4, 0);
      INSERT INTO diary_entries (id, session_id, regions, noted_at_ms, role, title)
        VALUES ('t1', 's1', '[{"sourceId":"q1","page":1,"x":0.6,"y":0.1,"w":0.3,"h":0.2}]', ${notedAtMs}, 'timeline', ''),
          ('k1', 's1', '[{"sourceId":"q2","page":0,"x":0.1,"y":0.1,"w":0.5,"h":0.5}]', NULL, 'context', 'Lageplan');
    `);
    db.close();

    // When: Feldspur opens it
    const store = ProjectStore.open(file);
    try {
      // Then: the noted-at time stays the entry's time; no entry turns into a margin note of today's sense
      expect(store.getDiaryEntry("t1")).toMatchObject({
        notedAtPlainDateTimeMs: notedAtMs,
        marginNoteOfDiaryEntryId: null,
        role: "timeline",
        frames: [{ sourceId: "q1", scanPageIndex: 1, x: 0.6, y: 0.1, width: 0.3, height: 0.2 }],
      });
      expect(store.getDiaryEntry("k1")).toMatchObject({
        role: "context",
        title: "Lageplan",
        marginNoteOfDiaryEntryId: null,
      });
      // And: the pages are called as in v0.5 (second double page of the PDF “8–9”, its right half “9”; the image “4”)
      const scanPages = store.listScanPages("s1");
      const pdfScan = getLabelledScan({ id: "q1", label: "T-01", fileName: "Heft.pdf" }, scanPages);
      const imageScan = getLabelledScan({ id: "q2", label: "T-02", fileName: "Blatt.jpg" }, scanPages);
      expect(getLabelledScanPages(pdfScan.scanPages, 2).map((page) => page.diaryPageLabel)).toEqual(["6–7", "8–9"]);
      expect(getScanAndDiaryPageLabel(pdfScan, { scanPageIndex: 1, x: 0.6, width: 0.3 })).toBe("T-01 · S. 9");
      expect(getScanAndDiaryPageLabel(imageScan, { scanPageIndex: 0, x: 0.1, width: 0.5 })).toBe("T-02 · S. 4");
    } finally {
      store.close();
    }
  });

  it("keep the last export of a session from before stage 30, without what it could not know", () => {
    // Given: a project file of stage 29 with a last export
    const db = new Database(file);
    for (let stage = 0; stage < 29; stage++) db.exec(MIGRATIONS[stage]!);
    db.pragma("user_version = 29");
    db.exec(`
      INSERT INTO project_meta (key, value) VALUES ('name', 'Alt');
      INSERT INTO sessions (id, title, date, time_zone, diary_lookback_ms)
        VALUES ('s1', 'Wochenmarkt', '2026-09-14', 'Europe/Berlin', 600000);
      INSERT INTO export_records (session_id, exported_at, dir, files, duration_ms, options, fingerprint)
        VALUES ('s1', '2026-09-16T16:20:00.000Z', '/Ausgabe', '["Feldtag.docx"]', 1000,
          '{"video":false,"resolve":false,"mixAudio":true,"realtime":true}',
          '{"version":4,"content":"c","originals":{}}');
    `);
    db.close();
    // When: Feldspur opens it
    const store = ProjectStore.open(file);
    // Then: the export is still there; its keys, stamps and duration are unknown, and it counts as finished
    expect(store.getExportRecord("s1")).toMatchObject({
      files: ["Feldtag.docx"],
      exportSettings: { video: false, videoQuality: "balanced" },
      montageId: "",
      tookDurationMs: null,
      reusableFileKeys: { montageVideo: null, documentVariables: null, companionLog: null },
      fileStamps: {},
      isIncomplete: false,
    });
    store.close();
  });

  it("remember the last export per folder from stage 33 on", () => {
    // Given: a project file of stage 32 with a last export
    const db = new Database(file);
    for (let stage = 0; stage < 32; stage++) db.exec(MIGRATIONS[stage]!);
    db.pragma("user_version = 32");
    db.exec(`
      INSERT INTO sessions (id, title, date, time_zone, diary_lookback_ms)
        VALUES ('s1', 'Wochenmarkt', '2026-09-14', 'Europe/Berlin', 600000);
      INSERT INTO export_records (session_id, exported_at, dir, files, duration_ms, options, fingerprint, took_duration_ms)
        VALUES ('s1', '2026-09-16T16:20:00.000Z', '/Ausgabe/A', '["A.docx"]', 1000, '{"video":false,"resolve":false,"mixAudio":true,"realtime":true}',
          '{"version":4,"content":"c","originals":{}}', 5000);
    `);
    db.close();
    // When: Feldspur opens it, and an export goes into another folder
    const store = ProjectStore.open(file);
    const firstExport = store.getExportRecord("s1")!;
    expect(firstExport).toMatchObject({ folder: "/Ausgabe/A", files: ["A.docx"], tookDurationMs: 5000 });
    // Which steps of the change log it holds was not kept yet (stage 34).
    expect(firstExport.newestExportedStepNumber).toBeNull();
    store.saveExportRecord({ ...firstExport, folder: "/Ausgabe/B", exportedAt: "2026-09-17T09:00:00.000Z" });
    // Then: both are remembered, the newest is the last export
    expect(store.listExportRecords("s1").map((exportRecord) => exportRecord.folder)).toEqual([
      "/Ausgabe/B",
      "/Ausgabe/A",
    ]);
    expect(store.getExportRecord("s1")!.folder).toBe("/Ausgabe/B");
    // And: a new export into a folder replaces only the one there
    store.saveExportRecord({ ...firstExport, exportedAt: "2026-09-18T09:00:00.000Z" });
    expect(store.listExportRecords("s1").map((exportRecord) => exportRecord.folder)).toEqual([
      "/Ausgabe/A",
      "/Ausgabe/B",
    ]);
    // And: with the session they go
    store.deleteSession("s1");
    expect(store.listExportRecords("s1")).toEqual([]);
    store.close();
  });

  it.each`
    storedMontageFormat          | projectExportDefaults
    ${'{"height":540,"fps":15}'} | ${{ videoHeight: 540, videoFps: 15 }}
    ${'{"height":1080}'}         | ${{ videoHeight: 1080, videoFps: null }}
    ${"not JSON"}                | ${null}
    ${null}                      | ${null}
  `(
    "turn the stored montage format $storedMontageFormat into the defaults for the export $projectExportDefaults (stage 31)",
    ({
      storedMontageFormat,
      projectExportDefaults,
    }: {
      storedMontageFormat: string | null;
      projectExportDefaults: unknown;
    }) => {
      // Given: a project file of stage 30, in which resolution and frame rate were stored on their own
      const db = new Database(file);
      for (let stage = 0; stage < 30; stage++) db.exec(MIGRATIONS[stage]!);
      db.pragma("user_version = 30");
      const insertMeta = db.prepare("INSERT INTO project_meta (key, value) VALUES (?, ?)");
      insertMeta.run("name", "Alt");
      if (storedMontageFormat !== null) insertMeta.run("montage_format", storedMontageFormat);
      db.close();
      // When: Feldspur opens it
      const store = ProjectStore.open(file);
      // Then: the values are part of the defaults, and the old key is gone
      const storedDefaults = store.getMeta("export_defaults");
      expect(storedDefaults === undefined ? null : JSON.parse(storedDefaults)).toEqual(projectExportDefaults);
      expect(store.getMeta("montage_format")).toBeUndefined();
      store.close();
    },
  );

  it("leave the contributors as they are, only a tab in a name becomes a space (stage 32)", () => {
    // Given: a project file of stage 31 with contributors for the project and for two sessions, one name with a tab
    const db = new Database(file);
    for (let stage = 0; stage < 31; stage++) db.exec(MIGRATIONS[stage]!);
    db.pragma("user_version = 31");
    const projectDataset = '{"title":"Markt","contributors":"Jo Muster, 0000-0002-1825-0097\\nKim (Dozentin)"}';
    const insertMeta = db.prepare("INSERT INTO project_meta (key, value) VALUES (?, ?)");
    insertMeta.run("name", "Alt");
    insertMeta.run("dataset", projectDataset);
    const insertSession = db.prepare(
      "INSERT INTO sessions (id, title, date, time_zone, diary_lookback_ms, dataset) VALUES (?, 'Markt', '2026-09-14', 'Europe/Berlin', 600000, ?)",
    );
    insertSession.run("s1", JSON.stringify({ contributors: "Toni\tOst\nJo Muster", license: "CC0" }));
    insertSession.run("s2", "{}");
    db.close();
    // When: Feldspur opens it
    const store = ProjectStore.open(file);
    // Then: nobody gets a role, and everything else is as before
    expect(store.getMeta("dataset")).toBe(projectDataset);
    expect(store.getSession("s1").dataset).toEqual({ contributors: "Toni Ost\nJo Muster", license: "CC0" });
    expect(store.getSession("s2").dataset).toEqual({});
    store.close();
  });

  it("call the export folder “folder” in the exports, the defaults and the change log (stage 35)", () => {
    // Given: a project file of stage 34 with an export, an export folder, and the step that chose it in the change log
    const db = new Database(file);
    for (let stage = 0; stage < 34; stage++) db.exec(MIGRATIONS[stage]!);
    db.pragma("user_version = 34");
    const storedDefaultsBefore = '{"video":true,"exportDir":null}';
    const storedDefaults = '{"video":true,"exportDir":"/Ausgabe \\"A\\""}';
    const insertMeta = db.prepare("INSERT INTO project_meta (key, value) VALUES (?, ?)");
    insertMeta.run("name", "Alt");
    insertMeta.run("export_defaults", storedDefaults);
    db.exec(`
      INSERT INTO sessions (id, title, date, time_zone, diary_lookback_ms)
        VALUES ('s1', 'Wochenmarkt', '2026-09-14', 'Europe/Berlin', 600000);
      INSERT INTO export_records (session_id, exported_at, dir, files, duration_ms, options, fingerprint)
        VALUES ('s1', '2026-09-16T16:20:00.000Z', '/Ausgabe/A', '["A.docx"]', 1000, '{"video":false,"resolve":false,"mixAudio":true,"realtime":true}',
          '{"version":9,"content":"c","originals":{}}');
    `);
    const insertLog = db.prepare(
      "INSERT INTO change_log (step, at, label, table_name, op, row_key, before, after) VALUES (?, '2026-09-16T16:00:00.000Z', 'Vorgaben', 'project_meta', ?, '2', ?, ?)",
    );
    const toLoggedRow = (key: string, value: string) => JSON.stringify({ key, value });
    insertLog.run(1, "insert", null, toLoggedRow("export_defaults", storedDefaultsBefore));
    insertLog.run(
      2,
      "update",
      toLoggedRow("export_defaults", storedDefaultsBefore),
      toLoggedRow("export_defaults", storedDefaults),
    );
    // A row of another key stays as it is, also if its text looks alike.
    insertLog.run(3, "insert", null, toLoggedRow("name", storedDefaults));
    db.close();
    // When: Feldspur opens it
    const store = ProjectStore.open(file);
    // Then: only the names changed
    expect(store.getExportRecord("s1")).toMatchObject({ folder: "/Ausgabe/A", files: ["A.docx"] });
    const renamedDefaults = { video: true, exportFolder: '/Ausgabe "A"' };
    expect(JSON.parse(store.getMeta("export_defaults")!)).toEqual(renamedDefaults);
    const parseLoggedValue = (row: Record<string, unknown> | null) => row && JSON.parse(row.value as string);
    // Opening an old file adds a change of its own after these.
    const loggedChanges = store.history.getLoggedChanges("project_meta").slice(0, 3);
    expect(loggedChanges.map(({ before, after }) => [parseLoggedValue(before), parseLoggedValue(after)])).toEqual([
      [null, { video: true, exportFolder: null }],
      [{ video: true, exportFolder: null }, renamedDefaults],
      [null, JSON.parse(storedDefaults)],
    ]);
    // And: undoing a later choice brings the renamed defaults back
    store.history.record("Ausgabeordner", () => store.setMeta("export_defaults", '{"exportFolder":"/Ausgabe/B"}'));
    store.history.undo();
    expect(JSON.parse(store.getMeta("export_defaults")!)).toEqual(renamedDefaults);
    store.close();
  });

  it("name the renamed columns, keys and change log entries as the code does (stage 36)", () => {
    // Given: a project file of stage 35 with a decided contradiction, a diary entry, an export and their change log
    const db = new Database(file);
    for (let stage = 0; stage < 35; stage++) db.exec(MIGRATIONS[stage]!);
    db.pragma("user_version = 35");
    const DECIDED_AT = "2026-09-15T08:00:00.000Z";
    const seenBefore = [
      { id: "e1", kind: "metadata", differenceMs: 4000 },
      { id: "e2", kind: "spoken", differenceMs: 0 },
    ];
    const decisionBefore = JSON.stringify({
      at: DECIDED_AT,
      basisId: "e1",
      basisKind: "metadata",
      seen: seenBefore,
      reason: 'kind "geprüft"',
    });
    db.prepare("INSERT INTO project_meta (key, value) VALUES ('name', 'Markt')").run();
    db.exec(`
      INSERT INTO sessions (id, title, date, time_zone, diary_lookback_ms)
        VALUES ('s1', 'Wochenmarkt', '2026-09-14', 'Europe/Berlin', 600000);
      INSERT INTO devices (id, session_id, label) VALUES ('d1', 's1', 'Kamera');
      INSERT INTO sources (id, session_id, device_id, label, kind, original_path, file_name, size_bytes, sha256, imported_at)
        VALUES ('v1', 's1', 'd1', 'V-01', 'video', '/raw/C0001.MP4', 'C0001.MP4', 1, '${"a".repeat(64)}', '2026-09-14T18:00:00.000Z');
      INSERT INTO diary_entries (id, session_id, mode, short_text) VALUES ('t1', 's1', 'short', 'Ankunft');
      INSERT INTO export_records (session_id, exported_at, folder, files, duration_ms, options, fingerprint)
        VALUES ('s1', '2026-09-16T16:20:00.000Z', '/Ausgabe', '[]', 1000, '{"video":false,"resolve":false,"mixAudio":true,"realtime":true}',
          '{"version":9,"content":"c","originals":{}}');
    `);
    const insertEvidence = db.prepare(
      "INSERT INTO time_evidence (id, source_id, kind, clock, plain_date_time_ms, uncertainty_ms, detail, decision) VALUES (?, 'v1', ?, 'reference', 0, 0, '', ?)",
    );
    insertEvidence.run("e1", "metadata", null);
    insertEvidence.run("e3", "checked", decisionBefore);
    const insertLog = db.prepare(
      "INSERT INTO change_log (step, at, label, table_name, op, row_key, before, after) VALUES (?, '2026-09-16T16:00:00.000Z', 'Schritt', ?, 'update', 'x', ?, ?)",
    );
    const insertLoggedChange = (stepNumber: number, table: string, before: object, after: object) =>
      insertLog.run(stepNumber, table, JSON.stringify(before), JSON.stringify(after));
    insertLoggedChange(1, "sources", { id: "v1", kind: "photo" }, { id: "v1", kind: "video" });
    insertLoggedChange(
      2,
      "time_evidence",
      { id: "e3", kind: "checked", decision: null },
      { id: "e3", kind: "checked", decision: decisionBefore },
    );
    insertLoggedChange(3, "diary_entries", { id: "t1", mode: "scan" }, { id: "t1", mode: "short" });
    insertLoggedChange(4, "project_meta", { key: "name", value: "name" }, { key: "name", value: "Markt" });
    // An anchor's `kind` and an episode edit's `mode` keep their names.
    insertLoggedChange(5, "sync_anchors", { id: "a1", kind: "clap" }, { id: "a1", kind: "manual" });
    insertLoggedChange(6, "episode_edits", { id: "p1", mode: "include" }, { id: "p1", mode: "exclude" });
    db.close();

    // When: Feldspur opens it
    const store = ProjectStore.open(file);

    // Then: every value is stored under the new name
    const decision = {
      at: DECIDED_AT,
      placementBasisId: "e1",
      placementBasisKind: "metadata",
      seen: [
        { id: "e1", evidenceKind: "metadata", differenceMs: 4000 },
        { id: "e2", evidenceKind: "spoken", differenceMs: 0 },
      ],
      reason: 'kind "geprüft"',
    };
    expect(store.getMeta("project_name")).toBe("Markt");
    expect(store.getMeta("name")).toBeUndefined();
    expect(store.getSource("v1").sourceKind).toBe("video");
    expect(store.getEvidence("e1")).toMatchObject({ evidenceKind: "metadata", decision: null });
    expect(store.getEvidence("e3")).toMatchObject({ evidenceKind: "checked", decision });
    expect(store.getDiaryEntry("t1").diaryEntryMode).toBe("short");
    expect(store.getExportRecord("s1")!.exportSettings.video).toBe(false);
    // And: so it does in the change log, where a decision stays a text; steps keep their numbers
    const getLoggedRows = (table: string) => {
      const [firstChange] = store.history.getLoggedChanges(table);
      return [firstChange!.before, firstChange!.after];
    };
    expect(getLoggedRows("sources")).toEqual([
      { id: "v1", source_kind: "photo" },
      { id: "v1", source_kind: "video" },
    ]);
    const [evidenceBefore, evidenceAfter] = getLoggedRows("time_evidence");
    expect(evidenceBefore).toEqual({ id: "e3", evidence_kind: "checked", decision: null });
    expect(JSON.parse(evidenceAfter!.decision as string)).toEqual(decision);
    expect(evidenceAfter!.evidence_kind).toBe("checked");
    expect(getLoggedRows("diary_entries")).toEqual([
      { id: "t1", diary_entry_mode: "scan" },
      { id: "t1", diary_entry_mode: "short" },
    ]);
    expect(getLoggedRows("project_meta")).toEqual([
      { key: "project_name", value: "name" },
      { key: "project_name", value: "Markt" },
    ]);
    expect(getLoggedRows("sync_anchors")).toEqual([
      { id: "a1", kind: "sharp-sound" },
      { id: "a1", kind: "manual" },
    ]);
    expect(getLoggedRows("episode_edits")).toEqual([
      { id: "p1", mode: "include" },
      { id: "p1", mode: "exclude" },
    ]);
    expect(store.history.getNewestLoggedStepNumber()).toBeGreaterThanOrEqual(6);
    store.close();
  });

  it("leave the times typed before stage 37 with a known day, so no session loses its date", () => {
    // Given: a project file from stage 36, whose session follows its material and is placed by a typed time only
    const db = new Database(file);
    for (const migration of MIGRATIONS.slice(0, 36)) db.exec(migration);
    db.pragma("user_version = 36");
    db.exec(`
      INSERT INTO sessions (id, title, date, time_zone, diary_lookback_ms, is_date_following_material)
        VALUES ('s1', 'Wochenmarkt', '2026-09-14', 'Europe/Berlin', 600000, 1);
      INSERT INTO sources (id, session_id, label, source_kind, original_path, file_name, size_bytes, sha256, imported_at)
        VALUES ('q1', 's1', 'A-01', 'audio', '/roh/1.wav', '1.wav', 1, '${"1".repeat(64)}', '2026-09-14T12:00:00.000Z');
      INSERT INTO time_evidence (id, source_id, evidence_kind, clock, plain_date_time_ms, uncertainty_ms, detail)
        VALUES ('e1', 'q1', 'manual', 'reference', ${Date.UTC(2026, 8, 14, 10, 15)}, 1000, 'Von Hand');
    `);
    db.close();

    // When
    const store = ProjectStore.open(file);

    // Then
    expect(store.getEvidence("e1").isDateUnknown).toBe(false);
    const timelineInput = store.loadResolveInput("s1");
    const placedFiles = getPlacedFiles(timelineInput.sources, resolveTimeline(timelineInput));
    expect(isDateUnknown(timelineInput.session, placedFiles)).toBe(false);
    expect(store.getSession("s1").isDateUnknown).toBe(false);
    store.close();
  });

  it("say of every session whether its date is unknown, and rename the mark of typed times (stage 38)", () => {
    // Given: a project file from stage 37 whose sessions differ in what is known about their day
    const db = new Database(file);
    for (const migration of MIGRATIONS.slice(0, 37)) db.exec(migration);
    db.pragma("user_version = 37");
    const insertSession = db.prepare(
      `INSERT INTO sessions (id, title, date, time_zone, diary_lookback_ms, is_date_following_material)
        VALUES (?, ?, '2026-09-14', 'Europe/Berlin', 600000, ?)`,
    );
    const insertSource = db.prepare(
      `INSERT INTO sources (id, session_id, label, source_kind, original_path, file_name, size_bytes, sha256, imported_at)
        VALUES (?, ?, 'A-01', 'audio', '/roh/1.wav', '1.wav', 1, '${"1".repeat(64)}', '2026-09-14T12:00:00.000Z')`,
    );
    const insertEvidence = db.prepare(
      `INSERT INTO time_evidence
        (id, source_id, evidence_kind, clock, plain_date_time_ms, uncertainty_ms, detail, is_day_open)
        VALUES (?, ?, ?, 'reference', ${Date.UTC(2026, 8, 14, 10, 15)}, 1000, '', ?)`,
    );
    const addSession = (id: string, isFollowing: boolean, evidence?: { evidenceKind: string; isDayOpen: boolean }) => {
      insertSession.run(id, id, Number(isFollowing));
      if (!evidence) return;
      insertSource.run(`${id}-source`, id);
      insertEvidence.run(`${id}-evidence`, `${id}-source`, evidence.evidenceKind, Number(evidence.isDayOpen));
    };
    addSession("empty", true);
    addSession("typed", true, { evidenceKind: "manual", isDayOpen: true });
    addSession("dated", true, { evidenceKind: "metadata", isDayOpen: false });
    addSession("by-hand", false, { evidenceKind: "manual", isDayOpen: true });
    // And: a logged change of such a typed time, and one of a table that has no such mark
    const insertLog = db.prepare(
      `INSERT INTO change_log (step_number, at, label, table_name, op, row_key, before, after)
        VALUES (?, '2026-09-16T16:00:00.000Z', 'Schritt', ?, 'update', 'x', ?, ?)`,
    );
    insertLog.run(1, "time_evidence", '{"id":"e1","is_day_open":1}', '{"id":"e1","is_day_open":0}');
    insertLog.run(2, "devices", '{"label":"is_day_open"}', '{"label":"Kamera"}');
    db.close();

    // When
    const store = ProjectStore.open(file);

    // Then
    const isDateUnknownBySessionId = store.listSessions().map((session) => [session.id, session.isDateUnknown]);
    expect(Object.fromEntries(isDateUnknownBySessionId)).toEqual({
      empty: true,
      typed: true,
      dated: false,
      "by-hand": false,
    });
    expect(store.getEvidence("typed-evidence").isDateUnknown).toBe(true);
    expect(store.getEvidence("dated-evidence").isDateUnknown).toBe(false);
    expect(store.history.getLoggedChanges("time_evidence")).toMatchObject([
      { before: { id: "e1", is_date_unknown: 1 }, after: { id: "e1", is_date_unknown: 0 } },
    ]);
    expect(store.history.getLoggedChanges("time_evidence")[0]!.before).not.toHaveProperty("is_day_open");
    expect(store.history.getLoggedChanges("devices")).toMatchObject([
      { before: { label: "is_day_open" }, after: { label: "Kamera" } },
    ]);
    // And: working the value out is neither an entry of the change log nor a step to undo
    expect(store.history.getLoggedChanges("sessions")).toEqual([]);
    expect(store.history.getState().undo).toBeNull();
    store.close();
  });

  it("call anchors found from claps after sharp sounds, in the change log too, and keep their notes (stage 39)", () => {
    // Given: a project file from stage 38 with an anchor of every kind, one of them with a German sentence from before
    // stage 23 in its note
    const db = new Database(file);
    for (const migration of MIGRATIONS.slice(0, 38)) db.exec(migration);
    db.pragma("user_version = 38");
    db.exec(`
      INSERT INTO sessions (id, title, date, time_zone, diary_lookback_ms)
        VALUES ('s1', 'Wochenmarkt', '2026-09-14', 'Europe/Berlin', 600000);
      INSERT INTO sources (id, session_id, label, source_kind, original_path, file_name, size_bytes, sha256, imported_at)
        VALUES ('q1', 's1', 'A-01', 'audio', '/roh/1.wav', '1.wav', 1, '${"1".repeat(64)}', '2026-09-14T12:00:00.000Z'),
          ('q2', 's1', 'V-01', 'video', '/roh/2.mp4', '2.mp4', 1, '${"2".repeat(64)}', '2026-09-14T12:00:00.000Z');
      INSERT INTO sync_anchors (id, session_id, kind, a_source_id, a_at_media_ms, b_source_id, b_at_media_ms,
          uncertainty_ms, note, matching_clap_count)
        VALUES ('k1', 's1', 'clap', 'q1', 1000, 'q2', 2000, 20, '', 3),
          ('k2', 's1', 'clap', 'q1', 1000, 'q2', 2000, 20, '3 Klatscher passen zusammen', NULL),
          ('k3', 's1', 'audio-correlation', 'q1', 1000, 'q2', 2000, 50, '', NULL),
          ('k4', 's1', 'manual', 'q1', 1000, 'q2', 2000, 1000, 'clap', NULL);
    `);
    // And: logged changes of these anchors, and one of another table that uses the same field names
    const insertLog = db.prepare(
      `INSERT INTO change_log (step_number, at, label, table_name, op, row_key, before, after)
        VALUES (?, '2026-09-16T16:00:00.000Z', 'Schritt', ?, ?, 'x', ?, ?)`,
    );
    const insertLoggedChange = (table: string, op: string, before: object | null, after: object | null) =>
      insertLog.run(1, table, op, before && JSON.stringify(before), after && JSON.stringify(after));
    const storedAnchor = { id: "k1", kind: "clap", note: "3 Klatscher passen zusammen", matching_clap_count: 3 };
    insertLoggedChange("sync_anchors", "insert", null, storedAnchor);
    insertLoggedChange("sync_anchors", "delete", storedAnchor, null);
    // Logged before stage 23, when there was no count
    insertLoggedChange("sync_anchors", "update", { id: "k2", kind: "clap" }, { id: "k2", kind: "manual" });
    insertLoggedChange("devices", "update", { kind: "clap" }, { kind: "clap", matching_clap_count: 1 });
    db.close();

    // When: Feldspur opens it
    const store = ProjectStore.open(file);

    // Then: the anchors have the new kind and field name, and their notes are unchanged
    expect(
      store.listAnchors("s1").map(({ id, kind, note, matchingSharpSoundCount }) => ({
        id,
        kind,
        note,
        matchingSharpSoundCount,
      })),
    ).toEqual([
      { id: "k1", kind: "sharp-sound", note: "", matchingSharpSoundCount: 3 },
      { id: "k2", kind: "sharp-sound", note: "3 Klatscher passen zusammen", matchingSharpSoundCount: null },
      { id: "k3", kind: "audio-correlation", note: "", matchingSharpSoundCount: null },
      { id: "k4", kind: "manual", note: "clap", matchingSharpSoundCount: null },
    ]);
    // And: the change log has the new names in `before` and `after`, but only for anchors
    const sharpSoundAnchor = {
      id: "k1",
      kind: "sharp-sound",
      note: "3 Klatscher passen zusammen",
      matching_sharp_sound_count: 3,
    };
    const getLoggedRows = (table: string) =>
      store.history.getLoggedChanges(table).map(({ before, after }) => ({ before, after }));
    expect(getLoggedRows("sync_anchors")).toEqual([
      { before: null, after: sharpSoundAnchor },
      { before: sharpSoundAnchor, after: null },
      { before: { id: "k2", kind: "sharp-sound" }, after: { id: "k2", kind: "manual" } },
    ]);
    expect(getLoggedRows("devices")).toEqual([
      { before: { kind: "clap" }, after: { kind: "clap", matching_clap_count: 1 } },
    ]);
    store.close();
  });

  it.each(Array.from({ length: SCHEMA_VERSION - 1 }, (_, index) => index + 1))(
    "lift an empty file from state %i to today's without errors",
    (version) => {
      const db = new Database(file);
      for (let userVersion = 0; userVersion < version; userVersion++) db.exec(MIGRATIONS[userVersion]!);
      db.pragma(`user_version = ${version}`);
      db.prepare("INSERT INTO project_meta (key, value) VALUES ('name', 'Alt')").run();
      db.close();
      const store = ProjectStore.open(file);
      expect(store.listSessions()).toEqual([]);
      store.close();
    },
  );
});

function getFingerprint(sql: string) {
  return createHash("sha256").update(sql).digest("hex").slice(0, 16);
}
