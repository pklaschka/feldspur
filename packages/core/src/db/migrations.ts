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
  // 15: context: sources and diary entries that are deliberately placed before the chronology without a time of day
  // (issue #108)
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
  // 18: per device, a clock that showed a wrong day and what the creation time of its recordings means (#251)
  `
  ALTER TABLE devices ADD COLUMN date_shift_days INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE devices ADD COLUMN stamp_meaning TEXT NOT NULL DEFAULT 'auto';
  `,
  // 19: column and key names as in the code (rules in AGENTS.md, “Aus Reviews gelernt”). Only names change, never
  // values. A point on the timeline without time zone is “plain date time” as in Temporal, a moment (UTC) is “epoch”,
  // a position in a file is “media” (also in the audio analysis); the column `follows` names the recording that is
  // continued; frames of diary entries spell out width and height; the change log names the table in full. Entries of
  // the change log written before get the same new names, so a field never appears under two names in it.
  `
  ALTER TABLE time_evidence RENAME COLUMN local_ms TO plain_date_time_ms;
  ALTER TABLE time_evidence RENAME COLUMN utc_ms TO epoch_ms;
  ALTER TABLE diary_entries RENAME COLUMN noted_at_ms TO noted_at_plain_date_time_ms;
  ALTER TABLE sources RENAME COLUMN follows TO continues_source_id;
  ALTER TABLE change_log RENAME COLUMN tbl TO table_name;
  ALTER TABLE transcript_lines RENAME COLUMN at_ms TO at_media_ms;
  ALTER TABLE source_notes RENAME COLUMN from_ms TO from_media_ms;
  ALTER TABLE source_notes RENAME COLUMN to_ms TO to_media_ms;
  ALTER TABLE episode_edits RENAME COLUMN from_ms TO from_media_ms;
  ALTER TABLE episode_edits RENAME COLUMN to_ms TO to_media_ms;

  -- Renamed columns in the columns before and after of the change log (JSON objects). An UPDATE … FROM applies only
  -- one matching rename per row, so tables with two renamed columns get a second pass.
  CREATE TEMP TABLE renamed_columns (
    pass INTEGER NOT NULL, table_name TEXT NOT NULL, old_name TEXT NOT NULL, new_name TEXT NOT NULL
  );
  INSERT INTO temp.renamed_columns VALUES
    (1, 'time_evidence', 'local_ms', 'plain_date_time_ms'),
    (2, 'time_evidence', 'utc_ms', 'epoch_ms'),
    (1, 'diary_entries', 'noted_at_ms', 'noted_at_plain_date_time_ms'),
    (1, 'sources', 'follows', 'continues_source_id'),
    (1, 'transcript_lines', 'at_ms', 'at_media_ms'),
    (1, 'source_notes', 'from_ms', 'from_media_ms'),
    (2, 'source_notes', 'to_ms', 'to_media_ms'),
    (1, 'episode_edits', 'from_ms', 'from_media_ms'),
    (2, 'episode_edits', 'to_ms', 'to_media_ms');
  UPDATE change_log
    SET before = json_set(json_remove(before, '$.' || renamed.old_name), '$.' || renamed.new_name,
      json_extract(before, '$.' || renamed.old_name))
    FROM temp.renamed_columns AS renamed
    WHERE renamed.pass = 1 AND change_log.table_name = renamed.table_name AND json_valid(before)
      AND json_type(before, '$.' || renamed.old_name) IS NOT NULL;
  UPDATE change_log
    SET after = json_set(json_remove(after, '$.' || renamed.old_name), '$.' || renamed.new_name,
      json_extract(after, '$.' || renamed.old_name))
    FROM temp.renamed_columns AS renamed
    WHERE renamed.pass = 1 AND change_log.table_name = renamed.table_name AND json_valid(after)
      AND json_type(after, '$.' || renamed.old_name) IS NOT NULL;
  UPDATE change_log
    SET before = json_set(json_remove(before, '$.' || renamed.old_name), '$.' || renamed.new_name,
      json_extract(before, '$.' || renamed.old_name))
    FROM temp.renamed_columns AS renamed
    WHERE renamed.pass = 2 AND change_log.table_name = renamed.table_name AND json_valid(before)
      AND json_type(before, '$.' || renamed.old_name) IS NOT NULL;
  UPDATE change_log
    SET after = json_set(json_remove(after, '$.' || renamed.old_name), '$.' || renamed.new_name,
      json_extract(after, '$.' || renamed.old_name))
    FROM temp.renamed_columns AS renamed
    WHERE renamed.pass = 2 AND change_log.table_name = renamed.table_name AND json_valid(after)
      AND json_type(after, '$.' || renamed.old_name) IS NOT NULL;
  DROP TABLE temp.renamed_columns;

  -- Frames of diary entries (a JSON array as text): in every frame “w” becomes “width” and “h” becomes “height”. The
  -- same text sits in the table and, as a string, in the columns before and after of the change log; all of them are
  -- collected, renamed once, and written back.
  CREATE TEMP TABLE old_frames (place TEXT NOT NULL, row_id TEXT NOT NULL, regions TEXT NOT NULL);
  INSERT INTO temp.old_frames
    SELECT 'entry', id, regions FROM diary_entries WHERE json_valid(regions) AND json_type(regions) = 'array';
  INSERT INTO temp.old_frames
    SELECT 'before', id, json_extract(before, '$.regions') FROM change_log
    WHERE table_name = 'diary_entries' AND json_valid(before) AND json_type(before, '$.regions') = 'text'
      AND json_valid(json_extract(before, '$.regions')) AND json_type(json_extract(before, '$.regions')) = 'array';
  INSERT INTO temp.old_frames
    SELECT 'after', id, json_extract(after, '$.regions') FROM change_log
    WHERE table_name = 'diary_entries' AND json_valid(after) AND json_type(after, '$.regions') = 'text'
      AND json_valid(json_extract(after, '$.regions')) AND json_type(json_extract(after, '$.regions')) = 'array';
  CREATE TEMP TABLE new_frames AS
    SELECT place, row_id, (
      SELECT '' || json_group_array(json(
        CASE WHEN json_type(value, '$.h') IS NULL THEN value
          ELSE json_set(json_remove(value, '$.h'), '$.height', json_extract(value, '$.h')) END
      ) ORDER BY key)
      FROM (
        SELECT key, CASE WHEN json_type(value, '$.w') IS NULL THEN value
          ELSE json_set(json_remove(value, '$.w'), '$.width', json_extract(value, '$.w')) END AS value
        FROM json_each(old_frames.regions)
      )
    ) AS regions
    FROM temp.old_frames;
  UPDATE diary_entries SET regions = frames.regions
    FROM temp.new_frames AS frames WHERE frames.place = 'entry' AND frames.row_id = diary_entries.id;
  UPDATE change_log SET before = json_set(before, '$.regions', frames.regions)
    FROM temp.new_frames AS frames WHERE frames.place = 'before' AND frames.row_id = CAST(change_log.id AS TEXT);
  UPDATE change_log SET after = json_set(after, '$.regions', frames.regions)
    FROM temp.new_frames AS frames WHERE frames.place = 'after' AND frames.row_id = CAST(change_log.id AS TEXT);
  DROP TABLE temp.old_frames;
  DROP TABLE temp.new_frames;

  -- Audio analysis (a cache, not in the change log): positions in the file are “media” too. Idle gaps
  -- {startMs, endMs} become {startMediaMs, endMediaMs}, loud passages {atMs, …} become {atMediaMs, …}; values stay, so
  -- nothing has to be analysed again.
  UPDATE audio_analysis SET idle = (
    SELECT '' || json_group_array(json(
      CASE WHEN json_type(value, '$.startMs') IS NULL OR json_type(value, '$.endMs') IS NULL THEN value
        ELSE json_set(json_remove(value, '$.startMs', '$.endMs'),
          '$.startMediaMs', json_extract(value, '$.startMs'), '$.endMediaMs', json_extract(value, '$.endMs')) END
    ) ORDER BY key)
    FROM json_each(audio_analysis.idle)
  ) WHERE json_valid(idle) AND json_type(idle) = 'array';
  UPDATE audio_analysis SET loud_in_idle = (
    SELECT '' || json_group_array(json(
      CASE WHEN json_type(value, '$.atMs') IS NULL THEN value
        ELSE json_set(json_remove(value, '$.atMs'), '$.atMediaMs', json_extract(value, '$.atMs')) END
    ) ORDER BY key)
    FROM json_each(audio_analysis.loud_in_idle)
  ) WHERE json_valid(loud_in_idle) AND json_type(loud_in_idle) = 'array';
  `,
  // 20: the volume setting of a source is called “volume”, not “level”, in the columns as in the code (naming
  // proposal `volume-data-types`); the gain says that it is the one set by hand. Only names change, never values. The
  // change log gets the same names, as in stage 19.
  `
  ALTER TABLE sources RENAME COLUMN level_mode TO volume_mode;
  ALTER TABLE sources RENAME COLUMN level_gain_db TO volume_manual_gain_db;
  ALTER TABLE sources RENAME COLUMN level_compress TO volume_compress;
  -- The measured level is not specific to speech; a cache table, so no entries in the change log.
  ALTER TABLE audio_analysis RENAME COLUMN speech_level_db TO volume_level_db;

  -- The change log: one statement per column and side, since an entry can hold all three keys. Only rows of
  -- sources; another table may have a key with the same name.
  UPDATE change_log
    SET before = json_set(json_remove(before, '$.level_mode'), '$.volume_mode',
      json_extract(before, '$.level_mode'))
    WHERE table_name = 'sources' AND json_valid(before) AND json_type(before, '$.level_mode') IS NOT NULL;
  UPDATE change_log
    SET before = json_set(json_remove(before, '$.level_gain_db'), '$.volume_manual_gain_db',
      json_extract(before, '$.level_gain_db'))
    WHERE table_name = 'sources' AND json_valid(before) AND json_type(before, '$.level_gain_db') IS NOT NULL;
  UPDATE change_log
    SET before = json_set(json_remove(before, '$.level_compress'), '$.volume_compress',
      json_extract(before, '$.level_compress'))
    WHERE table_name = 'sources' AND json_valid(before) AND json_type(before, '$.level_compress') IS NOT NULL;
  UPDATE change_log
    SET after = json_set(json_remove(after, '$.level_mode'), '$.volume_mode',
      json_extract(after, '$.level_mode'))
    WHERE table_name = 'sources' AND json_valid(after) AND json_type(after, '$.level_mode') IS NOT NULL;
  UPDATE change_log
    SET after = json_set(json_remove(after, '$.level_gain_db'), '$.volume_manual_gain_db',
      json_extract(after, '$.level_gain_db'))
    WHERE table_name = 'sources' AND json_valid(after) AND json_type(after, '$.level_gain_db') IS NOT NULL;
  UPDATE change_log
    SET after = json_set(json_remove(after, '$.level_compress'), '$.volume_compress',
      json_extract(after, '$.level_compress'))
    WHERE table_name = 'sources' AND json_valid(after) AND json_type(after, '$.level_compress') IS NOT NULL;
  `,
  // 21: who was present at a session (= „Forschende im Feld“ in the session's details): researchers of the project,
  // chosen per session. Deleting a session or a person deletes these rows explicitly first (`ProjectStore`), so the
  // history logs every deletion; the foreign keys only guard against rows without their session or person.
  `
  CREATE TABLE session_persons (
    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    person_id TEXT NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
    PRIMARY KEY (session_id, person_id)
  );
  CREATE INDEX session_persons_person ON session_persons(person_id);
  `,
  // 22: the clock of a time that already is reference time is called “reference”, as in the code, instead of “true”
  // (“true time”). Only the value changes; the change log gets it too, so undoing a step writes back the new value.
  // Neither the montage ID nor the export fingerprint contains this value, so both stay the same.
  `
  UPDATE time_evidence SET clock = 'reference' WHERE clock = 'true';
  UPDATE change_log SET before = json_set(before, '$.clock', 'reference')
    WHERE table_name = 'time_evidence' AND json_valid(before) AND json_type(before, '$.clock') = 'text'
      AND json_extract(before, '$.clock') = 'true';
  UPDATE change_log SET after = json_set(after, '$.clock', 'reference')
    WHERE table_name = 'time_evidence' AND json_valid(after) AND json_type(after, '$.clock') = 'text'
      AND json_extract(after, '$.clock') = 'true';
  `,
  // 23: an anchor suggested from claps keeps how many claps matched, as a number; the card of the anchor says it in
  // the language of the UI. Until now the audio analysis wrote it as a German sentence into the note. Notes stored
  // before stay as they are (owner's decision), so older anchors keep their sentence and get no number.
  `
  ALTER TABLE sync_anchors ADD COLUMN matching_clap_count INTEGER;
  `,
  // 24: whether the compressor is on reads as a state, in the column as in the code (`Source.isVolumeCompressed`),
  // instead of the verb “compress”. Only the name changes, never a value; the change log gets the same name, as in
  // stage 20. The export fingerprint contains the name (`FINGERPRINT_VERSION` in `packages/media/src/export/last-export/export-state.ts`).
  `
  ALTER TABLE sources RENAME COLUMN volume_compress TO is_volume_compressed;
  UPDATE change_log
    SET before = json_set(json_remove(before, '$.volume_compress'), '$.is_volume_compressed',
      json_extract(before, '$.volume_compress'))
    WHERE table_name = 'sources' AND json_valid(before) AND json_type(before, '$.volume_compress') IS NOT NULL;
  UPDATE change_log
    SET after = json_set(json_remove(after, '$.volume_compress'), '$.is_volume_compressed',
      json_extract(after, '$.volume_compress'))
    WHERE table_name = 'sources' AND json_valid(after) AND json_type(after, '$.volume_compress') IS NOT NULL;
  `,
  // 25: a session's date can follow its material: while it does, it is the day of the earliest placed recording, until
  // a date is set by hand (`apps/desktop/src/main/time-evidence/material-date.ts`). Sessions from before were all dated by hand, so
  // they start with 0 and their dates never move; neither the montage ID nor the export fingerprint contains the value.
  `
  ALTER TABLE sessions ADD COLUMN is_date_following_material INTEGER NOT NULL DEFAULT 0;
  `,
  // 26: scan pages (= „Scanseiten“): what is entered per image or PDF page of a diary scan gets a row of its own, only
  // where something is entered: the page's label in the notebook (“4”, “6–7”, “A1”; null = counted on from the page
  // before), whether it shows a double page (null = like the page before), that there is no entry on it, and how far it
  // is turned (in degrees clockwise: 0, 90, 180 or 270). The page numbering of a scan moves there: `first_page` becomes
  // the label of its first page (a double page as the range “n–n+1”), `page_spread` its `is_scan_spread`, and both
  // columns go, in the change log too (keys removed from rows of sources, as in stages 19 and 20). The labels counted
  // on from it are the same as the page numbers before, so the session transcript and the montage ID stay as they were.
  // Plus the PDF page counts as a cache, and per diary entry the entry a margin note (= „Randnotiz“, an entry without
  // its own time) belongs to and whether the researcher said that an entry ends on its page. In the frames of diary
  // entries the scan page is called `scanPageIndex` instead of `page`, in the change log too (as in stage 19); the
  // montage ID still hashes it as `page` (`FRAME_FIELD_IN_MONTAGE_ID` in
  // `packages/media/src/session-transcript/session-transcript.ts`). The page number entered by hand on a frame is
  // called `diaryPageNumber` instead of `pageNo` (the montage ID hashes it as `pageNo`), and the column of these frames
  // is called `frames` instead of `regions` (`DiaryEntry.frames`), in the change log too.
  `
  CREATE TABLE scan_pages (
    source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
    scan_page_index INTEGER NOT NULL,
    own_diary_page_label TEXT,
    is_scan_spread INTEGER,
    has_no_diary_entry INTEGER NOT NULL DEFAULT 0,
    rotation_degrees INTEGER NOT NULL DEFAULT 0 CHECK (rotation_degrees IN (0, 90, 180, 270)),
    PRIMARY KEY (source_id, scan_page_index)
  );
  INSERT INTO scan_pages (source_id, scan_page_index, own_diary_page_label, is_scan_spread)
    SELECT id, 0,
      CASE
        WHEN first_page IS NULL THEN NULL
        WHEN page_spread THEN first_page || '–' || (first_page + 1)
        ELSE CAST(first_page AS TEXT)
      END,
      CASE WHEN page_spread THEN 1 ELSE 0 END
    FROM sources WHERE first_page IS NOT NULL OR page_spread;
  ALTER TABLE sources DROP COLUMN first_page;
  ALTER TABLE sources DROP COLUMN page_spread;
  UPDATE change_log SET before = json_remove(before, '$.first_page', '$.page_spread')
    WHERE table_name = 'sources' AND json_valid(before)
      AND (json_type(before, '$.first_page') IS NOT NULL OR json_type(before, '$.page_spread') IS NOT NULL);
  UPDATE change_log SET after = json_remove(after, '$.first_page', '$.page_spread')
    WHERE table_name = 'sources' AND json_valid(after)
      AND (json_type(after, '$.first_page') IS NOT NULL OR json_type(after, '$.page_spread') IS NOT NULL);

  CREATE TABLE scan_page_counts (
    source_id TEXT PRIMARY KEY REFERENCES sources(id) ON DELETE CASCADE,
    sha256 TEXT NOT NULL,
    scan_page_count INTEGER NOT NULL
  );

  ALTER TABLE diary_entries ADD COLUMN margin_note_of_diary_entry_id TEXT REFERENCES diary_entries(id) ON DELETE SET NULL;
  ALTER TABLE diary_entries ADD COLUMN is_end_confirmed INTEGER NOT NULL DEFAULT 0;

  -- Frames of diary entries (a JSON array as text): in every frame “page” becomes “scanPageIndex” and “pageNo” (the page
  -- number entered by hand) “diaryPageNumber”. The same text sits
  -- in the table and, as a string, in the columns before and after of the change log; all of them are collected,
  -- renamed once, and written back.
  CREATE TEMP TABLE old_frames (place TEXT NOT NULL, row_id TEXT NOT NULL, regions TEXT NOT NULL);
  INSERT INTO temp.old_frames
    SELECT 'entry', id, regions FROM diary_entries WHERE json_valid(regions) AND json_type(regions) = 'array';
  INSERT INTO temp.old_frames
    SELECT 'before', id, json_extract(before, '$.regions') FROM change_log
    WHERE table_name = 'diary_entries' AND json_valid(before) AND json_type(before, '$.regions') = 'text'
      AND json_valid(json_extract(before, '$.regions')) AND json_type(json_extract(before, '$.regions')) = 'array';
  INSERT INTO temp.old_frames
    SELECT 'after', id, json_extract(after, '$.regions') FROM change_log
    WHERE table_name = 'diary_entries' AND json_valid(after) AND json_type(after, '$.regions') = 'text'
      AND json_valid(json_extract(after, '$.regions')) AND json_type(json_extract(after, '$.regions')) = 'array';
  CREATE TEMP TABLE new_frames AS
    SELECT place, row_id, (
      SELECT '' || json_group_array(json(
        CASE WHEN json_type(frame, '$.pageNo') IS NULL THEN frame
          ELSE json_set(json_remove(frame, '$.pageNo'), '$.diaryPageNumber', json_extract(frame, '$.pageNo')) END
      ) ORDER BY key)
      FROM (
        SELECT key, CASE WHEN json_type(value, '$.page') IS NULL THEN value
          ELSE json_set(json_remove(value, '$.page'), '$.scanPageIndex', json_extract(value, '$.page')) END AS frame
        FROM json_each(old_frames.regions)
      )
    ) AS regions
    FROM temp.old_frames;
  UPDATE diary_entries SET regions = frames.regions
    FROM temp.new_frames AS frames WHERE frames.place = 'entry' AND frames.row_id = diary_entries.id;
  UPDATE change_log SET before = json_set(before, '$.regions', frames.regions)
    FROM temp.new_frames AS frames WHERE frames.place = 'before' AND frames.row_id = CAST(change_log.id AS TEXT);
  UPDATE change_log SET after = json_set(after, '$.regions', frames.regions)
    FROM temp.new_frames AS frames WHERE frames.place = 'after' AND frames.row_id = CAST(change_log.id AS TEXT);
  DROP TABLE temp.old_frames;
  DROP TABLE temp.new_frames;
  ALTER TABLE diary_entries RENAME COLUMN regions TO frames;
  UPDATE change_log SET before = json_set(json_remove(before, '$.regions'), '$.frames', json_extract(before, '$.regions'))
    WHERE table_name = 'diary_entries' AND json_valid(before) AND json_type(before, '$.regions') IS NOT NULL;
  UPDATE change_log SET after = json_set(json_remove(after, '$.regions'), '$.frames', json_extract(after, '$.regions'))
    WHERE table_name = 'diary_entries' AND json_valid(after) AND json_type(after, '$.regions') IS NOT NULL;
  `,
  // 27: Transcription. A transcript line says whether it was imported and not read yet, a diary entry whether it counts
  // as typed up (= „abgetippt“). Entries whose chosen form has text count as typed up; for “scan” nobody can tell a
  // choice from the default, so those stay open.
  `
  ALTER TABLE transcript_lines ADD COLUMN is_unread_import INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE diary_entries ADD COLUMN is_transcribed INTEGER NOT NULL DEFAULT 0;
  UPDATE diary_entries SET is_transcribed = 1
    WHERE (mode = 'short' AND trim(short_text, ' ' || char(9, 10, 13)) <> '')
      OR (mode = 'full' AND trim(full_text, ' ' || char(9, 10, 13)) <> '');
  `,
  // 28: Image description (= „Bildbeschreibung“): what an image file shows, in words.
  `
  ALTER TABLE sources ADD COLUMN image_description TEXT NOT NULL DEFAULT '';
  `,
  // 29: Main image: the column of a further image (of a diary page or a photo stack) that names the image it belongs to
  // is called as in the code. Entries of the change log written before get the same new name.
  `
  ALTER TABLE sources RENAME COLUMN part_of TO main_image_id;
  UPDATE change_log
    SET before = json_set(json_remove(before, '$.part_of'), '$.main_image_id', json_extract(before, '$.part_of'))
    WHERE table_name = 'sources' AND json_valid(before) AND json_type(before, '$.part_of') IS NOT NULL;
  UPDATE change_log
    SET after = json_set(json_remove(after, '$.part_of'), '$.main_image_id', json_extract(after, '$.part_of'))
    WHERE table_name = 'sources' AND json_valid(after) AND json_type(after, '$.part_of') IS NOT NULL;
  `,
  // 30: Last export: its montage ID, how long it took, what the next export needs to leave files in the folder, and
  // whether it was finished.
  `
  ALTER TABLE export_records ADD COLUMN montage_id TEXT NOT NULL DEFAULT '';
  ALTER TABLE export_records ADD COLUMN took_duration_ms INTEGER;
  ALTER TABLE export_records ADD COLUMN reusable_file_keys TEXT NOT NULL DEFAULT '{}';
  ALTER TABLE export_records ADD COLUMN file_stamps TEXT NOT NULL DEFAULT '{}';
  ALTER TABLE export_records ADD COLUMN is_incomplete INTEGER NOT NULL DEFAULT 0;
  `,
  // 31: Defaults for the export (= „Vorgaben für die Ausgabe“): resolution and frame rate, stored on their own so far,
  // become the first values of `export_defaults`. What is missing or not valid there gets the default when read. The
  // change log keeps its old entries: they name what was changed then, under the key it had.
  `
  INSERT INTO project_meta (key, value)
    SELECT 'export_defaults',
      json_object('videoHeight', json_extract(value, '$.height'), 'videoFps', json_extract(value, '$.fps'))
    FROM project_meta
    WHERE key = 'montage_format' AND json_valid(value) AND json_type(value) = 'object';
  DELETE FROM project_meta WHERE key = 'montage_format';
  `,
  // 32: Role of a contributor (= „Rolle“): in the text of the contributors a tab now separates the person from the
  // role. A tab that was already there was part of a name and becomes a space, so nobody gets a role they were not
  // given. Everything else stays as it is. The stage also keeps an older Feldspur from opening the file: it would take
  // the role for a part of the name.
  `
  UPDATE project_meta SET value = json_set(value, '$.contributors', replace(json_extract(value, '$.contributors'), char(9), ' '))
    WHERE key = 'dataset' AND json_valid(value) AND instr(json_extract(value, '$.contributors'), char(9)) > 0;
  UPDATE sessions
    SET dataset = json_set(dataset, '$.contributors', replace(json_extract(dataset, '$.contributors'), char(9), ' '))
    WHERE json_valid(dataset) AND instr(json_extract(dataset, '$.contributors'), char(9)) > 0;
  `,
  // 33: Exports of a session are remembered per folder, not only the last one: whoever goes back to an earlier export
  // folder finds that its files are still recognised.
  `
  CREATE TABLE export_records_by_dir (
    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    exported_at TEXT NOT NULL,
    dir TEXT NOT NULL,
    files TEXT NOT NULL DEFAULT '[]',
    duration_ms INTEGER NOT NULL,
    options TEXT NOT NULL DEFAULT '{}',
    fingerprint TEXT NOT NULL DEFAULT '{}',
    montage_id TEXT NOT NULL DEFAULT '',
    took_duration_ms INTEGER,
    reusable_file_keys TEXT NOT NULL DEFAULT '{}',
    file_stamps TEXT NOT NULL DEFAULT '{}',
    is_incomplete INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (session_id, dir)
  );
  INSERT INTO export_records_by_dir (session_id, exported_at, dir, files, duration_ms, options, fingerprint, montage_id,
      took_duration_ms, reusable_file_keys, file_stamps, is_incomplete)
    SELECT session_id, exported_at, dir, files, duration_ms, options, fingerprint, montage_id, took_duration_ms,
      reusable_file_keys, file_stamps, is_incomplete
    FROM export_records;
  DROP TABLE export_records;
  ALTER TABLE export_records_by_dir RENAME TO export_records;
  `,
  // 34: An export remembers up to which step of the change log it holds the project; before, only its time said so, and
  // the clock of a computer can be set back. Exports from before have no number (null).
  `
  ALTER TABLE export_records ADD COLUMN newest_exported_step_number INTEGER;
  `,
  // 35: A folder is called “folder” everywhere, no longer “dir” in some places: the column of the exports and the
  // export folder in the defaults for the export, in the change log too. There the defaults are a text inside the JSON
  // of a row; `'' ||` keeps them one.
  // Only the names change, never a value; neither the montage ID nor the export fingerprint contains them.
  `
  ALTER TABLE export_records RENAME COLUMN dir TO folder;
  UPDATE project_meta
    SET value = json_set(json_remove(value, '$.exportDir'), '$.exportFolder', json_extract(value, '$.exportDir'))
    WHERE key = 'export_defaults' AND json_valid(value) AND json_type(value, '$.exportDir') IS NOT NULL;
  UPDATE change_log
    SET before = json_set(before, '$.value', '' || json_set(json_remove(json_extract(before, '$.value'), '$.exportDir'),
      '$.exportFolder', json_extract(json_extract(before, '$.value'), '$.exportDir')))
    WHERE table_name = 'project_meta' AND json_valid(before) AND json_extract(before, '$.key') = 'export_defaults'
      AND json_valid(json_extract(before, '$.value'))
      AND json_type(json_extract(before, '$.value'), '$.exportDir') IS NOT NULL;
  UPDATE change_log
    SET after = json_set(after, '$.value', '' || json_set(json_remove(json_extract(after, '$.value'), '$.exportDir'),
      '$.exportFolder', json_extract(json_extract(after, '$.value'), '$.exportDir')))
    WHERE table_name = 'project_meta' AND json_valid(after) AND json_extract(after, '$.key') = 'export_defaults'
      AND json_valid(json_extract(after, '$.value'))
      AND json_type(json_extract(after, '$.value'), '$.exportDir') IS NOT NULL;
  `,
  // 36: The project file uses the same names as the code, word for word: the kind of a source and of a time evidence
  // (also in what a decision weighed) and the evidence a decision is based on, how much of a diary entry is given as
  // text, the settings of an export, the number of a step and the name of the project. A bare “kind”, “mode” or “name”
  // does not say of what. The change log gets the same new names. Only names change, never a value; the montage ID
  // contains none of them, the export fingerprint does (`FINGERPRINT_VERSION` 10 at the time, in
  // `packages/media/src/export/last-export/export-state.ts`).
  `
  ALTER TABLE sources RENAME COLUMN kind TO source_kind;
  ALTER TABLE time_evidence RENAME COLUMN kind TO evidence_kind;
  ALTER TABLE diary_entries RENAME COLUMN mode TO diary_entry_mode;
  ALTER TABLE export_records RENAME COLUMN options TO export_settings;
  ALTER TABLE change_log RENAME COLUMN step TO step_number;
  DROP INDEX change_log_step;
  CREATE INDEX change_log_step_number ON change_log(step_number);
  UPDATE change_log
    SET before = json_set(json_remove(before, '$.kind'), '$.source_kind', json_extract(before, '$.kind'))
    WHERE table_name = 'sources' AND json_valid(before) AND json_type(before, '$.kind') IS NOT NULL;
  UPDATE change_log
    SET after = json_set(json_remove(after, '$.kind'), '$.source_kind', json_extract(after, '$.kind'))
    WHERE table_name = 'sources' AND json_valid(after) AND json_type(after, '$.kind') IS NOT NULL;
  UPDATE change_log
    SET before = json_set(json_remove(before, '$.kind'), '$.evidence_kind', json_extract(before, '$.kind'))
    WHERE table_name = 'time_evidence' AND json_valid(before) AND json_type(before, '$.kind') IS NOT NULL;
  UPDATE change_log
    SET after = json_set(json_remove(after, '$.kind'), '$.evidence_kind', json_extract(after, '$.kind'))
    WHERE table_name = 'time_evidence' AND json_valid(after) AND json_type(after, '$.kind') IS NOT NULL;
  UPDATE change_log
    SET before = json_set(json_remove(before, '$.mode'), '$.diary_entry_mode', json_extract(before, '$.mode'))
    WHERE table_name = 'diary_entries' AND json_valid(before) AND json_type(before, '$.mode') IS NOT NULL;
  UPDATE change_log
    SET after = json_set(json_remove(after, '$.mode'), '$.diary_entry_mode', json_extract(after, '$.mode'))
    WHERE table_name = 'diary_entries' AND json_valid(after) AND json_type(after, '$.mode') IS NOT NULL;
  UPDATE time_evidence SET decision = json_set(decision, '$.seen', json((
      SELECT json_group_array(json(CASE WHEN json_type(value, '$.kind') IS NULL THEN value
        ELSE json_set(json_remove(value, '$.kind'), '$.evidenceKind', json_extract(value, '$.kind')) END) ORDER BY key)
      FROM json_each(decision, '$.seen')
    )))
    WHERE json_valid(decision) AND json_type(decision, '$.seen') = 'array';
  UPDATE change_log
    SET before = json_set(before, '$.decision', '' || json_set(json_extract(before, '$.decision'), '$.seen', json((
      SELECT json_group_array(json(CASE WHEN json_type(value, '$.kind') IS NULL THEN value
        ELSE json_set(json_remove(value, '$.kind'), '$.evidenceKind', json_extract(value, '$.kind')) END) ORDER BY key)
      FROM json_each(json_extract(before, '$.decision'), '$.seen')
    ))))
    WHERE table_name = 'time_evidence' AND json_valid(before) AND json_type(before, '$.decision') = 'text'
      AND json_valid(json_extract(before, '$.decision')) AND json_type(json_extract(before, '$.decision'), '$.seen') = 'array';
  UPDATE change_log
    SET after = json_set(after, '$.decision', '' || json_set(json_extract(after, '$.decision'), '$.seen', json((
      SELECT json_group_array(json(CASE WHEN json_type(value, '$.kind') IS NULL THEN value
        ELSE json_set(json_remove(value, '$.kind'), '$.evidenceKind', json_extract(value, '$.kind')) END) ORDER BY key)
      FROM json_each(json_extract(after, '$.decision'), '$.seen')
    ))))
    WHERE table_name = 'time_evidence' AND json_valid(after) AND json_type(after, '$.decision') = 'text'
      AND json_valid(json_extract(after, '$.decision')) AND json_type(json_extract(after, '$.decision'), '$.seen') = 'array';
  UPDATE time_evidence
    SET decision = json_set(json_remove(decision, '$.basisId'), '$.placementBasisId', json_extract(decision, '$.basisId'))
    WHERE json_valid(decision) AND json_type(decision, '$.basisId') IS NOT NULL;
  UPDATE change_log
    SET before = json_set(before, '$.decision', '' || json_set(
      json_remove(json_extract(before, '$.decision'), '$.basisId'),
      '$.placementBasisId', json_extract(json_extract(before, '$.decision'), '$.basisId')))
    WHERE table_name = 'time_evidence' AND json_valid(before) AND json_type(before, '$.decision') = 'text'
      AND json_valid(json_extract(before, '$.decision'))
      AND json_type(json_extract(before, '$.decision'), '$.basisId') IS NOT NULL;
  UPDATE change_log
    SET after = json_set(after, '$.decision', '' || json_set(
      json_remove(json_extract(after, '$.decision'), '$.basisId'),
      '$.placementBasisId', json_extract(json_extract(after, '$.decision'), '$.basisId')))
    WHERE table_name = 'time_evidence' AND json_valid(after) AND json_type(after, '$.decision') = 'text'
      AND json_valid(json_extract(after, '$.decision'))
      AND json_type(json_extract(after, '$.decision'), '$.basisId') IS NOT NULL;
  UPDATE time_evidence
    SET decision = json_set(json_remove(decision, '$.basisKind'), '$.placementBasisKind', json_extract(decision, '$.basisKind'))
    WHERE json_valid(decision) AND json_type(decision, '$.basisKind') IS NOT NULL;
  UPDATE change_log
    SET before = json_set(before, '$.decision', '' || json_set(
      json_remove(json_extract(before, '$.decision'), '$.basisKind'),
      '$.placementBasisKind', json_extract(json_extract(before, '$.decision'), '$.basisKind')))
    WHERE table_name = 'time_evidence' AND json_valid(before) AND json_type(before, '$.decision') = 'text'
      AND json_valid(json_extract(before, '$.decision'))
      AND json_type(json_extract(before, '$.decision'), '$.basisKind') IS NOT NULL;
  UPDATE change_log
    SET after = json_set(after, '$.decision', '' || json_set(
      json_remove(json_extract(after, '$.decision'), '$.basisKind'),
      '$.placementBasisKind', json_extract(json_extract(after, '$.decision'), '$.basisKind')))
    WHERE table_name = 'time_evidence' AND json_valid(after) AND json_type(after, '$.decision') = 'text'
      AND json_valid(json_extract(after, '$.decision'))
      AND json_type(json_extract(after, '$.decision'), '$.basisKind') IS NOT NULL;
  UPDATE project_meta SET key = 'project_name' WHERE key = 'name';
  UPDATE change_log SET before = json_set(before, '$.key', 'project_name')
    WHERE table_name = 'project_meta' AND json_valid(before) AND json_extract(before, '$.key') = 'name';
  UPDATE change_log SET after = json_set(after, '$.key', 'project_name')
    WHERE table_name = 'project_meta' AND json_valid(after) AND json_extract(after, '$.key') = 'name';
  `,
  // 37: a time of day typed while nobody knew the session's day yet is marked as such (`TimeEvidence.isDateUnknown`,
  // `packages/core/src/model.ts`), so it no longer passes for the day in the field. Times from before start with 0:
  // they already gave their session its date, and no date is taken away.
  `
  ALTER TABLE time_evidence ADD COLUMN is_day_open INTEGER NOT NULL DEFAULT 0;
  `,
  // 38: that mark is called as in the code (`TimeEvidence.isDateUnknown`), in the change log too; only the name
  // changes, never a value. A session gets the same mark: it says that no recording tells the date yet
  // (`FieldSession.isDateUnknown`). It follows from the places of all recordings, which SQL cannot compute; the store
  // fills it in the same transaction, once all stages are through (`fillSessionDateUnknown` in `store.ts`). Neither
  // the montage ID nor the export fingerprint contains either of them.
  `
  ALTER TABLE time_evidence RENAME COLUMN is_day_open TO is_date_unknown;
  UPDATE change_log
    SET before = json_set(json_remove(before, '$.is_day_open'), '$.is_date_unknown', json_extract(before, '$.is_day_open'))
    WHERE table_name = 'time_evidence' AND json_valid(before) AND json_type(before, '$.is_day_open') IS NOT NULL;
  UPDATE change_log
    SET after = json_set(json_remove(after, '$.is_day_open'), '$.is_date_unknown', json_extract(after, '$.is_day_open'))
    WHERE table_name = 'time_evidence' AND json_valid(after) AND json_type(after, '$.is_day_open') IS NOT NULL;
  ALTER TABLE sessions ADD COLUMN is_date_unknown INTEGER NOT NULL DEFAULT 0;
  `,
  // 39: anchors of the kind “clap” are now called “sharp-sound”, as the analysis finds any short, loud sound, such as a
  // door that slams. `matching_clap_count` is renamed to match (`SyncAnchor.matchingSharpSoundCount`).
  // The change log is updated too, so that the field has one name in the log and its CSV. This only applies to rows of
  // anchors, because other tables have their own `kind`. Undoing a step does not read the change log.
  // Notes stay unchanged, including the German sentences about claps from before migration 23 (owner's decision).
  // The montage ID and the export fingerprint contain neither the kind nor the count, so both stay the same.
  `
  ALTER TABLE sync_anchors RENAME COLUMN matching_clap_count TO matching_sharp_sound_count;
  UPDATE sync_anchors SET kind = 'sharp-sound' WHERE kind = 'clap';
  UPDATE change_log
    SET before = json_set(json_remove(before, '$.matching_clap_count'), '$.matching_sharp_sound_count',
      json_extract(before, '$.matching_clap_count'))
    WHERE table_name = 'sync_anchors' AND json_valid(before) AND json_type(before, '$.matching_clap_count') IS NOT NULL;
  UPDATE change_log
    SET after = json_set(json_remove(after, '$.matching_clap_count'), '$.matching_sharp_sound_count',
      json_extract(after, '$.matching_clap_count'))
    WHERE table_name = 'sync_anchors' AND json_valid(after) AND json_type(after, '$.matching_clap_count') IS NOT NULL;
  UPDATE change_log SET before = json_set(before, '$.kind', 'sharp-sound')
    WHERE table_name = 'sync_anchors' AND json_valid(before) AND json_extract(before, '$.kind') = 'clap';
  UPDATE change_log SET after = json_set(after, '$.kind', 'sharp-sound')
    WHERE table_name = 'sync_anchors' AND json_valid(after) AND json_extract(after, '$.kind') = 'clap';
  `,
];
