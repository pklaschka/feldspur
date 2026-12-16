/**
 * Make the change log readable: areas and kinds in German, per change the fields that changed. Used in the UI
 * (`apps/desktop/src/renderer/ChangeLog.tsx`) and for the CSV output (`apps/desktop/src/main/changelog.ts`). The steps
 * themselves are recorded by `packages/core/src/db/history.ts`, with the table and column names of the project file;
 * here they get German names.
 */
import type { ChangeEntry, ChangeStep } from "@feldspur/core";
import { formatPlainDateTimeMs, type PlainDateTimeMs } from "@feldspur/core/time";

/**
 * Tables of the project file as “Bereich” (area) in the log. Every new table that does not hold intermediate results
 * needs a name here (see AGENTS.md, “Neue Tabelle in der Projektdatei”; a test checks this).
 */
export const TABLE_LABEL: Record<string, string> = {
  project_meta: "Projekt",
  sessions: "Einsatz",
  persons: "Person",
  devices: "Gerät",
  sources: "Quelle",
  time_evidence: "Zeitbeleg",
  sync_anchors: "Anker",
  diary_entries: "Tagebucheintrag",
  transcript_lines: "Mitschrift",
  source_notes: "Notiz",
  episode_edits: "Episoden-Anpassung",
  session_persons: "Dabei waren",
};

/**
 * Label of a step. Steps without a label of their own arise outside undo (collecting, audio sync); their name follows
 * from what they changed.
 */
export function formatStepLabel(step: Pick<ChangeStep, "label" | "changes">): string {
  if (step.label) return step.label;
  if (step.changes.some((changeEntry) => ["sources", "devices", "time_evidence"].includes(changeEntry.table)))
    return "Dateien eingesammelt";
  if (step.changes.length && step.changes.every((changeEntry) => changeEntry.table === "sync_anchors"))
    return "Anker vorgeschlagen";
  return "Automatisch geändert";
}

/** Field names that occur frequently in the log, readable; unknown ones stay as in the database. */
export const FIELD_LABEL: Record<string, string> = {
  kind: "Art",
  clock: "Uhr",
  plain_date_time_ms: "Zeit (Geräteuhr)",
  epoch_ms: "Zeit (UTC)",
  at_media_ms: "Stelle in der Datei",
  uncertainty_ms: "Genauigkeit",
  detail: "Angabe",
  raw: "Rohwert",
  enabled: "eingeschaltet",
  decision: "Entscheidung",
  source_id: "Quelle",
  label: "Beschriftung",
  offset_ms: "Uhrabweichung",
  timestamps_are_utc: "Zeitstempel in UTC",
};

/** Kind of change to a row. */
export const OP_LABEL: Record<ChangeEntry["op"], string> = {
  insert: "angelegt",
  update: "geändert",
  delete: "gelöscht",
};

/** A changed field with the value before and after (raw values from the project file, null = empty). */
export interface FieldChange {
  field: string;
  before: unknown;
  after: unknown;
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

const KIND_TEXT: Record<string, string> = {
  metadata: "Metadaten",
  filename: "Dateiname",
  spoken: "angesagt",
  anchor: "Anker",
  manual: "von Hand",
  checked: "geprüft",
};

/** Stored decision (column `decision` of a time evidence) in readable form: “Stand beim Entscheiden: …”. */
export function formatDecision(storedValue: unknown): string | null {
  let decision: unknown = storedValue;
  if (typeof storedValue === "string") {
    try {
      decision = JSON.parse(storedValue);
    } catch {
      return null;
    }
  }
  if (!decision || typeof decision !== "object" || !("seen" in decision) || !Array.isArray(decision.seen)) return null;
  const formatSignedDuration = (durationMs: number) => {
    const seconds = Math.round(Math.abs(durationMs) / 1000);
    const durationDigits =
      seconds >= 3600
        ? `${Math.floor(seconds / 3600)}:${String(Math.floor((seconds % 3600) / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`
        : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
    return durationMs === 0 ? "±0" : `${durationMs < 0 ? "−" : "+"}${durationDigits}`;
  };
  const seen = (decision.seen as { kind: string; differenceMs: number }[])
    .map(
      (seenEvidence) =>
        `${KIND_TEXT[seenEvidence.kind] ?? seenEvidence.kind} ${formatSignedDuration(seenEvidence.differenceMs)}`,
    )
    .join(" · ");
  const reason =
    "reason" in decision && typeof decision.reason === "string" && decision.reason
      ? `; Begründung: ${decision.reason}`
      : "";
  return `Stand beim Entscheiden: ${seen || "keine weiteren Belege"}${reason}`;
}

/** Value for display: long texts shortened, empty as “—”. Decisions readable instead of as JSON. */
export function formatValue(value: unknown, max = 80, field?: string): string {
  if (value === null || value === undefined || value === "") return "—";
  if (field === "decision") return formatDecision(value) ?? "—";
  if (typeof value === "number") {
    // Times as time of day, spans in seconds; the raw value is in the CSV output.
    const formatDateTime = (plainDateTimeMs: PlainDateTimeMs) =>
      formatPlainDateTimeMs(Math.floor(plainDateTimeMs / 1000) * 1000).replace("T", " ");
    if (field === "plain_date_time_ms") return formatDateTime(value);
    if (field === "epoch_ms") return `${formatDateTime(value)} UTC`;
    if (field === "uncertainty_ms") return `± ${(value / 1000).toLocaleString("de-DE")} s`;
    if (field === "at_media_ms") return `${(value / 1000).toLocaleString("de-DE")} s`;
  }
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
