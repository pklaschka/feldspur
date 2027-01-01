/**
 * The change log in two forms. Language-neutral, for the main process and the UI alike: which tables, fields and
 * kinds of change it knows (`TABLE_LABEL`, `FIELD_LABEL`, `OP_LABEL`, `UNLABELLED_STEP_LABEL` as value lists), which
 * fields a change touched (`getFieldChanges`) and each value sorted by how it is shown (`getChangeLogValue`). In
 * German, for the CSV output and the search of the main process (`apps/desktop/src/main/project/changelog.ts`): the values of
 * those lists and `formatTableLabel`, `formatFieldLabel`, `formatStepLabel`, `formatValue`, `formatDecision`. The UI
 * writes the same in its own language with Lingui (`apps/desktop/src/renderer/i18n/changeLogTexts.ts`), keyed by the
 * same lists, so that a new table or field fails the type check there too.
 *
 * The steps themselves are recorded by `packages/core/src/db/history.ts`, with the table and column names of the
 * project file.
 */
import type { ChangeEntry, ChangeStep, EvidenceKind } from "@feldspur/core";
import { formatDuration, formatPlainDateTimeMs, SECOND_DURATION_MS } from "@feldspur/core/time";

/** A changed field with the value before and after (raw values from the project file, null = empty). */
export interface FieldChange {
  field: string;
  before: unknown;
  after: unknown;
}

/** A piece of time evidence the decision weighed: its kind and how far it was from the chosen time. */
export interface SeenEvidence {
  /** Kind of the time evidence (`EvidenceKind` of `packages/core`; an older file may hold another). */
  evidenceKind: string;
  /** Its time minus the chosen time; negative when it was earlier. */
  differenceMs: number;
}

/** A stored decision (column `decision` of a time evidence): what was weighed and why it was decided so. */
export interface StoredDecision {
  seen: SeenEvidence[];
  /** The reason typed when deciding; empty if none. */
  reason: string;
}

/**
 * A value of the log sorted by how it is shown, without words: each language writes it in its own (`formatValue`
 * here in German, `formatChangeLogValue` in the UI).
 */
export type ChangeLogValue =
  | { kind: "empty" }
  /** A time on the session's clock, cut to the second: “2026-09-14 10:40:50”. */
  | { kind: "plainDateTime"; dateTimeString: string }
  /** A moment in UTC, cut to the second, written like `plainDateTime`. */
  | { kind: "utcDateTime"; dateTimeString: string }
  /** How exact a time is, as a duration (column `uncertainty_ms`). */
  | { kind: "uncertainty"; durationMs: number }
  /** A position in a file (column `at_media_ms`). */
  | { kind: "mediaPosition"; atMediaMs: number }
  | { kind: "decision"; decision: StoredDecision }
  /** Anything else as text, JSON for objects; cut to the length asked for, with “…” at the end. */
  | { kind: "text"; text: string };

/**
 * Tables of the project file that appear in the change log, with their German name as “Bereich” (area) in the CSV.
 * Every new table that does not hold intermediate results needs an entry here (see AGENTS.md, “Neue Tabelle in der
 * Projektdatei”; a test checks this) and then a name in the UI.
 */
export const TABLE_LABEL = {
  /** Name and settings of the project, the dataset's fields. */
  project_meta: "Projekt",
  sessions: "Einsatz",
  /** Researchers of the project. */
  persons: "Person",
  devices: "Gerät",
  /** Files of a session. */
  sources: "Quelle",
  time_evidence: "Zeitbeleg",
  sync_anchors: "Anker",
  diary_entries: "Tagebucheintrag",
  /** Lines of the session transcript. */
  transcript_lines: "Mitschrift",
  source_notes: "Notiz",
  /** Episode boundaries moved by hand. */
  episode_edits: "Episoden-Anpassung",
  /** Which researchers were present at a session. */
  session_persons: "Forschende im Feld",
  /** What is entered for a scan page of a diary scan: its label, double page, no entry, turn. */
  scan_pages: "Scanseite",
} as const satisfies Record<string, string>;

/** A table of the project file that the change log names. */
export type LoggedTable = keyof typeof TABLE_LABEL;

/** Columns that occur frequently in the log, with their German name in the CSV; others stay as in the database. */
export const FIELD_LABEL = {
  /** Kind of a file. */
  source_kind: "Art",
  /** Kind of a time evidence. */
  evidence_kind: "Art",
  /** Kind of an anchor. */
  kind: "Art",
  /** Which clock a time evidence follows: `device` or `reference`. */
  clock: "Uhr",
  plain_date_time_ms: "Zeit (Geräteuhr)",
  epoch_ms: "Zeit (UTC)",
  at_media_ms: "Stelle in der Datei",
  /** Only the time of day of a piece of time evidence was typed, before anyone knew the date of the session. */
  is_date_unknown: "Datum unbekannt",
  uncertainty_ms: "Genauigkeit",
  detail: "Angabe",
  /** The time as read or typed, before Feldspur interpreted it. */
  raw: "Rohwert",
  enabled: "eingeschaltet",
  /** How a contradiction was decided (`formatDecision`). */
  decision: "Entscheidung",
  source_id: "Quelle",
  label: "Beschriftung",
  /** A device clock's offset. */
  offset_ms: "Uhrabweichung",
  timestamps_are_utc: "Zeitstempel in UTC",
  /** Whether the date of a session follows its material. */
  is_date_following_material: "Datum aus dem Material",
  /** For an anchor found from sharp sounds: how many of them agree on the same clock offset. */
  matching_sharp_sound_count: "Passende Geräusche",
  /** How a scan page is called in the notebook. */
  own_diary_page_label: "Seite im Tagebuch",
  /** Whether a scan page shows a double page. */
  is_scan_spread: "Doppelseite",
  /** A scan page has no diary entry on it. */
  has_no_diary_entry: "Kein Eintrag",
  /** How far a scan page is shown turned, in degrees clockwise: 0, 90, 180 or 270. */
  rotation_degrees: "Gedreht",
  /** A diary entry ends on its page. */
  is_end_confirmed: "Eintrag endet hier",
  /** Whether it has been decided how much of a diary entry is typed up as text. */
  is_transcribed: "Abgetippt",
  /** An imported transcript line nobody has read yet. */
  is_unread_import: "Importierte Zeile noch nicht gelesen",
} as const satisfies Record<string, string>;

/** A column of the project file that the change log names. */
export type LabelledField = keyof typeof FIELD_LABEL;

/** Kinds of change to a row, with their German name in the CSV. */
export const OP_LABEL = {
  insert: "angelegt",
  update: "geändert",
  delete: "gelöscht",
} as const satisfies Record<ChangeEntry["op"], string>;

/**
 * Steps without a label of their own arise outside undo; they are named after what they changed. German name in the
 * CSV.
 */
export const UNLABELLED_STEP_LABEL = {
  /** Collecting files: devices, sources and their time evidence. */
  filesCollected: "Dateien eingesammelt",
  /** The audio sync proposed anchors, and changed nothing else. */
  anchorsProposed: "Anker vorgeschlagen",
  /** Anything else changed without a label. */
  changedAutomatically: "Automatisch geändert",
} as const satisfies Record<string, string>;

/** What a step without a label of its own did, by what it changed. */
export type UnlabelledStepKind = keyof typeof UNLABELLED_STEP_LABEL;

/** Tables whose rows only collecting writes outside undo. */
const COLLECTED_TABLES: readonly string[] = ["sources", "devices", "time_evidence"] satisfies LoggedTable[];

/** German names of the kinds of time evidence, for decisions in the CSV and the search. */
const EVIDENCE_KIND_LABEL = {
  metadata: "Metadaten",
  filename: "Dateiname",
  spoken: "angesagt",
  anchor: "Anker",
  manual: "von Hand",
  checked: "geprüft",
} as const satisfies Record<EvidenceKind, string>;

/** Is the table one the change log names? Others (intermediate results) are shown by their name in the file. */
export function isLoggedTable(table: string): table is LoggedTable {
  return Object.hasOwn(TABLE_LABEL, table);
}

/** German name of a table for the CSV and the search; a table without one is written as in the project file. */
export function formatTableLabel(table: string): string {
  return isLoggedTable(table) ? TABLE_LABEL[table] : table;
}

/** Is the column one the change log names? Others are shown by their name in the database. */
export function isLabelledField(field: string): field is LabelledField {
  return Object.hasOwn(FIELD_LABEL, field);
}

/** German name of a column for the CSV and the search; a column without one is written as in the project file. */
export function formatFieldLabel(field: string): string {
  return isLabelledField(field) ? FIELD_LABEL[field] : field;
}

/** What a step without a label of its own did, read from the tables it changed. */
export function getUnlabelledStepKind(changes: readonly ChangeEntry[]): UnlabelledStepKind {
  if (changes.some((changeEntry) => COLLECTED_TABLES.includes(changeEntry.table))) return "filesCollected";
  if (changes.length && changes.every((changeEntry) => changeEntry.table === "sync_anchors")) return "anchorsProposed";
  return "changedAutomatically";
}

/** German label of a step for the CSV and the search: its own, or the one for what it changed. */
export function formatStepLabel(step: Pick<ChangeStep, "label" | "changes">): string {
  return step.label || UNLABELLED_STEP_LABEL[getUnlabelledStepKind(step.changes)];
}

/** Changed fields; on create and delete, all filled fields. */
export function getFieldChanges(changeEntry: ChangeEntry): FieldChange[] {
  const keys = [...new Set([...Object.keys(changeEntry.before ?? {}), ...Object.keys(changeEntry.after ?? {})])];
  return keys
    .map((field) => ({ field, before: changeEntry.before?.[field] ?? null, after: changeEntry.after?.[field] ?? null }))
    .filter((fieldChange) =>
      changeEntry.op === "update"
        ? JSON.stringify(fieldChange.before) !== JSON.stringify(fieldChange.after)
        : (fieldChange.before ?? fieldChange.after) !== null && (fieldChange.before ?? fieldChange.after) !== "",
    );
}

/**
 * A value of the log sorted by how it is shown. Times as date and time, spans in seconds and decisions readable
 * instead of as JSON; the raw value is in the CSV output.
 *
 * @param field The column the value comes from; it decides how a number is read.
 * @param maxLength Texts longer than this are cut.
 */
export function getChangeLogValue(field: string, value: unknown, maxLength: number): ChangeLogValue {
  if (value === null || value === undefined || value === "") return { kind: "empty" };
  if (field === "decision") {
    const decision = parseDecision(value);
    return decision ? { kind: "decision", decision } : { kind: "empty" };
  }
  if (typeof value === "number") {
    if (field === "plain_date_time_ms") return { kind: "plainDateTime", dateTimeString: formatLogDateTime(value) };
    if (field === "epoch_ms") return { kind: "utcDateTime", dateTimeString: formatLogDateTime(value) };
    if (field === "uncertainty_ms") return { kind: "uncertainty", durationMs: value };
    if (field === "at_media_ms") return { kind: "mediaPosition", atMediaMs: value };
  }
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return { kind: "text", text: text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text };
}

/** A stored decision (column `decision` of a time evidence) in German for the CSV; null if it is none. */
export function formatDecision(storedValue: unknown): string | null {
  const decision = parseDecision(storedValue);
  return decision && formatStoredDecision(decision);
}

/** A value in German, as the search of the main process reads it: see `getChangeLogValue`; empty as “—”. */
export function formatValue(value: unknown, maxLength: number, field: string): string {
  const shownValue = getChangeLogValue(field, value, maxLength);
  switch (shownValue.kind) {
    case "empty":
      return "—";
    case "plainDateTime":
      return shownValue.dateTimeString;
    case "utcDateTime":
      return `${shownValue.dateTimeString} UTC`;
    case "uncertainty":
      return `± ${(shownValue.durationMs / SECOND_DURATION_MS).toLocaleString("de-DE")} s`;
    case "mediaPosition":
      return `${(shownValue.atMediaMs / SECOND_DURATION_MS).toLocaleString("de-DE")} s`;
    case "decision":
      return formatStoredDecision(shownValue.decision);
    case "text":
      return shownValue.text;
  }
}

/** Reads a stored decision, as JSON text or already parsed; null if it is none. */
function parseDecision(storedValue: unknown): StoredDecision | null {
  let decision: unknown = storedValue;
  if (typeof storedValue === "string") {
    try {
      decision = JSON.parse(storedValue);
    } catch {
      return null;
    }
  }
  if (!decision || typeof decision !== "object" || !("seen" in decision) || !Array.isArray(decision.seen)) return null;
  const reason = "reason" in decision && typeof decision.reason === "string" ? decision.reason : "";
  return { seen: decision.seen as SeenEvidence[], reason };
}

/** A time as the log shows it: cut to the second, date and time apart by a space. */
function formatLogDateTime(dateTimeMs: number) {
  return formatPlainDateTimeMs(Math.floor(dateTimeMs / SECOND_DURATION_MS) * SECOND_DURATION_MS).replace("T", " ");
}

/** A decision in German: “Stand beim Entscheiden: …”. */
function formatStoredDecision(decision: StoredDecision): string {
  const formatSignedDuration = (durationMs: number) =>
    durationMs === 0 ? "±0" : formatDuration(durationMs, { sign: true });
  const seen = decision.seen
    .map(
      ({ evidenceKind, differenceMs }) =>
        `${isNamedEvidenceKind(evidenceKind) ? EVIDENCE_KIND_LABEL[evidenceKind] : evidenceKind} ${formatSignedDuration(differenceMs)}`,
    )
    .join(" · ");
  const reason = decision.reason ? `; Begründung: ${decision.reason}` : "";
  return `Stand beim Entscheiden: ${seen || "keine weiteren Belege"}${reason}`;
}

/** Is the stored kind one of the kinds with a name? Older files may hold others. */
function isNamedEvidenceKind(evidenceKind: string): evidenceKind is EvidenceKind {
  return Object.hasOwn(EVIDENCE_KIND_LABEL, evidenceKind);
}
