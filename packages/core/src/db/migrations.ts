/**
 * Migrations of the project file. Each stage runs exactly once, controlled via
 * `PRAGMA user_version`. Never change existing stages, only append new ones:
 * project files live in research archives for years.
 *
 * Applied on opening in `ProjectStore.open` (`packages/core/src/db/store.ts`); the number of stages is `SCHEMA_VERSION`
 * (`packages/core/src/db/backup.ts`). The same tables appear once more for queries and types in
 * `packages/core/src/db/schema.ts`. `packages/core/test/schema.test.ts` compares both versions,
 * `packages/core/test/migrations.test.ts` pins published stages by fingerprint. What else to do for a new table is in
 * AGENTS.md („Neue Tabelle in der Projektdatei“).
 */
export const MIGRATIONS: readonly string[] = [
  // 1: Grundmodell
  `
  CREATE TABLE project_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE sessions (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    date TEXT NOT NULL,
    place TEXT NOT NULL DEFAULT '',
    time_zone TEXT NOT NULL,
    diary_lookback_ms INTEGER NOT NULL,
    extra TEXT NOT NULL DEFAULT '{}'
  );
  CREATE TABLE persons (id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL DEFAULT '');
  CREATE TABLE devices (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    label TEXT NOT NULL,
    person_id TEXT REFERENCES persons(id) ON DELETE SET NULL,
    match_key TEXT NOT NULL DEFAULT '',
    is_reference INTEGER NOT NULL DEFAULT 0,
    clock_offset_ms INTEGER NOT NULL DEFAULT 0,
    clock_offset_uncertainty_ms INTEGER NOT NULL DEFAULT 0,
    offset_basis TEXT NOT NULL DEFAULT 'unknown',
    timestamps_are_utc INTEGER NOT NULL DEFAULT 0,
    filename_pattern TEXT
  );
  CREATE INDEX devices_session ON devices(session_id);
  CREATE TABLE sources (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    device_id TEXT REFERENCES devices(id) ON DELETE SET NULL,
    label TEXT NOT NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    original_path TEXT NOT NULL,
    file_name TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    sha256 TEXT NOT NULL,
    duration_ms INTEGER,
    metadata TEXT NOT NULL DEFAULT '{}',
    imported_at TEXT NOT NULL
  );
  CREATE INDEX sources_session ON sources(session_id);
  CREATE UNIQUE INDEX sources_session_sha ON sources(session_id, sha256);
  CREATE UNIQUE INDEX sources_session_label ON sources(session_id, label);
  CREATE TABLE time_evidence (
    id TEXT PRIMARY KEY,
    source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    clock TEXT NOT NULL,
    at_media_ms INTEGER NOT NULL DEFAULT 0,
    local_ms INTEGER NOT NULL,
    utc_ms INTEGER,
    uncertainty_ms INTEGER NOT NULL,
    detail TEXT NOT NULL,
    raw TEXT NOT NULL DEFAULT '',
    enabled INTEGER NOT NULL DEFAULT 1
  );
  CREATE INDEX evidence_source ON time_evidence(source_id);
  CREATE TABLE sync_anchors (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    a_source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
    a_at_media_ms INTEGER NOT NULL,
    b_source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
    b_at_media_ms INTEGER NOT NULL,
    uncertainty_ms INTEGER NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    enabled INTEGER NOT NULL DEFAULT 1
  );
  CREATE INDEX anchors_session ON sync_anchors(session_id);
  CREATE TABLE diary_entries (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    regions TEXT NOT NULL DEFAULT '[]',
    noted_at_ms INTEGER,
    lookback_ms INTEGER,
    mode TEXT NOT NULL DEFAULT 'scan',
    short_text TEXT NOT NULL DEFAULT '',
    full_text TEXT NOT NULL DEFAULT ''
  );
  CREATE INDEX diary_session ON diary_entries(session_id);
  `,
  // 2: anchor suggestions, audio analysis
  `
  ALTER TABLE sync_anchors ADD COLUMN proposed INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE sync_anchors ADD COLUMN confidence REAL;
  CREATE TABLE audio_analysis (
    source_id TEXT PRIMARY KEY REFERENCES sources(id) ON DELETE CASCADE,
    envelope BLOB NOT NULL,
    envelope_rate INTEGER NOT NULL,
    noise_floor_db REAL NOT NULL,
    idle TEXT NOT NULL DEFAULT '[]',
    loud_in_idle TEXT NOT NULL DEFAULT '[]',
    version INTEGER NOT NULL,
    analyzed_at TEXT NOT NULL
  );
  `,
  // 3: pages from several images, follow-up recordings
  `
  ALTER TABLE sources ADD COLUMN part_of TEXT REFERENCES sources(id) ON DELETE SET NULL;
  ALTER TABLE sources ADD COLUMN follows TEXT REFERENCES sources(id) ON DELETE SET NULL;
  `,
  // 4: Mitschrift
  `
  CREATE TABLE transcript_lines (
    id TEXT PRIMARY KEY,
    source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
    at_ms INTEGER NOT NULL,
    speaker TEXT NOT NULL DEFAULT '',
    text TEXT NOT NULL DEFAULT ''
  );
  CREATE INDEX transcript_source ON transcript_lines(source_id, at_ms);
  `,
  // 5: read timestamps marked as UTC as UTC by default. The setting was not
  // reachable in the UI so far, so nobody set it deliberately.
  `
  UPDATE devices SET timestamps_are_utc = 1;
  `,
  // 6: time zone of the device clock
  `
  ALTER TABLE devices ADD COLUMN time_zone TEXT;
  `,
  // 7: episodes only on request (previously always formed). Existing sessions start without too.
  `
  ALTER TABLE sessions ADD COLUMN episodes INTEGER NOT NULL DEFAULT 0;
  `,
  // 8: notes on files (with or without a range in the recording)
  `
  CREATE TABLE source_notes (
    id TEXT PRIMARY KEY,
    source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
    from_ms INTEGER,
    to_ms INTEGER,
    text TEXT NOT NULL DEFAULT '',
    done INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
  CREATE INDEX source_notes_source ON source_notes(source_id);
  `,
  // 9: loudness matching
  `
  ALTER TABLE sources ADD COLUMN level_mode TEXT NOT NULL DEFAULT 'auto';
  ALTER TABLE sources ADD COLUMN level_gain_db REAL NOT NULL DEFAULT 0;
  ALTER TABLE sources ADD COLUMN level_compress INTEGER NOT NULL DEFAULT 1;
  ALTER TABLE audio_analysis ADD COLUMN speech_level_db REAL;
  `,
  // 10: page numbering of diary scans (first page number, double pages)
  `
  ALTER TABLE sources ADD COLUMN first_page INTEGER;
  ALTER TABLE sources ADD COLUMN page_spread INTEGER NOT NULL DEFAULT 0;
  `,
  // 11: adjust episodes by hand (add or remove ranges per recording)
  `
  CREATE TABLE episode_edits (
    id TEXT PRIMARY KEY,
    source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
    from_ms INTEGER NOT NULL,
    to_ms INTEGER NOT NULL,
    mode TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX episode_edits_source ON episode_edits(source_id);
  `,
  // 12: permanent change log (every change with values before and after)
  `
  CREATE TABLE change_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    at TEXT NOT NULL,
    step INTEGER,
    label TEXT,
    tbl TEXT NOT NULL,
    op TEXT NOT NULL,
    row_key TEXT NOT NULL,
    before TEXT,
    after TEXT
  );
  CREATE INDEX change_log_step ON change_log(step);
  `,
  // 13: decision on contradicting time evidence (on the “geprüft” (checked) evidence): chosen evidence, reason, state
  `
  ALTER TABLE time_evidence ADD COLUMN decision TEXT;
  `,
  // 14: state of the last export per session (fingerprint), so “Veraltet” (outdated) survives a restart
  `
  CREATE TABLE export_records (
    session_id TEXT PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
    exported_at TEXT NOT NULL,
    dir TEXT NOT NULL,
    files TEXT NOT NULL DEFAULT '[]',
    duration_ms INTEGER NOT NULL,
    options TEXT NOT NULL DEFAULT '{}',
    fingerprint TEXT NOT NULL DEFAULT '{}'
  );
  `,
  // 15: context: sources and diary entries that deliberately stand before the chronology without a time of day (issue
  // #108)
  `
  ALTER TABLE sources ADD COLUMN role TEXT NOT NULL DEFAULT 'timeline';
  ALTER TABLE sources ADD COLUMN context_order INTEGER;
  ALTER TABLE sources ADD COLUMN context_made TEXT NOT NULL DEFAULT '';
  ALTER TABLE diary_entries ADD COLUMN role TEXT NOT NULL DEFAULT 'timeline';
  ALTER TABLE diary_entries ADD COLUMN context_order INTEGER;
  ALTER TABLE diary_entries ADD COLUMN title TEXT NOT NULL DEFAULT '';
  ALTER TABLE diary_entries ADD COLUMN context_made TEXT NOT NULL DEFAULT '';
  ALTER TABLE diary_entries ADD COLUMN context_refs TEXT NOT NULL DEFAULT '[]';
  `,
  // 16: dataset details per session, overriding those of the project (issue #206)
  `
  ALTER TABLE sessions ADD COLUMN dataset TEXT NOT NULL DEFAULT '{}';
  `,
  // 17: researchers get a short label (“TB”) and an ORCID iD; they are managed in “Projekt und Datensatz” (#251)
  `
  ALTER TABLE persons ADD COLUMN short TEXT NOT NULL DEFAULT '';
  ALTER TABLE persons ADD COLUMN orcid TEXT NOT NULL DEFAULT '';
  `,
  // 18: per device, a clock that stood on a wrong day and what the creation time of its recordings means (#251)
  `
  ALTER TABLE devices ADD COLUMN date_shift_days INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE devices ADD COLUMN stamp_meaning TEXT NOT NULL DEFAULT 'auto';
  `,
];
