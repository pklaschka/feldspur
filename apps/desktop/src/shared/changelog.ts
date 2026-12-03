/**
 * Make the change log readable: areas and kinds in German, per change the fields that changed. Used in the UI
 * (`apps/desktop/src/renderer/ChangeLog.tsx`) and for the CSV output (`apps/desktop/src/main/changelog.ts`). The steps
 * themselves are recorded by `packages/core/src/db/history.ts`, with the table and column names of the project file;
 * here they get German names.
 */
import type { ChangeEntry, ChangeStep } from "@feldspur/core";
import { formatLocal } from "@feldspur/core/time";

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
};

/**
 * Label of a step. Steps without a label of their own arise outside undo (collecting, audio sync); their name follows
 * from what they changed.
 */
export function stepLabel(s: Pick<ChangeStep, "label" | "changes">): string {
  if (s.label) return s.label;
  if (s.changes.some((c) => ["sources", "devices", "time_evidence"].includes(c.table))) return "Dateien eingesammelt";
  if (s.changes.length && s.changes.every((c) => c.table === "sync_anchors")) return "Anker vorgeschlagen";
  return "Automatisch geändert";
}

/** Field names that occur frequently in the log, readable; unknown ones stay as in the database. */
export const FIELD_LABEL: Record<string, string> = {
  kind: "Art",
  clock: "Uhr",
  local_ms: "Zeit (Geräteuhr)",
  utc_ms: "Zeit (UTC)",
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
export function fieldChanges(c: ChangeEntry): FieldChange[] {
  const keys = [...new Set([...Object.keys(c.before ?? {}), ...Object.keys(c.after ?? {})])];
  return keys
    .map((field) => ({ field, before: c.before?.[field] ?? null, after: c.after?.[field] ?? null }))
    .filter((f) =>
      c.op === "update"
        ? JSON.stringify(f.before) !== JSON.stringify(f.after)
        : (f.before ?? f.after) !== null && (f.before ?? f.after) !== "",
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
export function decisionText(v: unknown): string | null {
  let d: unknown = v;
  if (typeof v === "string") {
    try {
      d = JSON.parse(v);
    } catch {
      return null;
    }
  }
  if (!d || typeof d !== "object" || !("seen" in d) || !Array.isArray(d.seen)) return null;
  const sign = (ms: number) => {
    const s = Math.round(Math.abs(ms) / 1000);
    const t =
      s >= 3600
        ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`
        : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    return ms === 0 ? "±0" : `${ms < 0 ? "−" : "+"}${t}`;
  };
  const seen = (d.seen as { kind: string; differenceMs: number }[])
    .map((x) => `${KIND_TEXT[x.kind] ?? x.kind} ${sign(x.differenceMs)}`)
    .join(" · ");
  const reason = "reason" in d && typeof d.reason === "string" && d.reason ? `; Begründung: ${d.reason}` : "";
  return `Stand beim Entscheiden: ${seen || "keine weiteren Belege"}${reason}`;
}

/** Value for display: long texts shortened, empty as “—”. Decisions readable instead of as JSON. */
export function showValue(v: unknown, max = 80, field?: string): string {
  if (v === null || v === undefined || v === "") return "—";
  if (field === "decision") return decisionText(v) ?? "—";
  if (typeof v === "number") {
    // Times as time of day, spans in seconds; the raw value is in the CSV output.
    const iso = (ms: number) => formatLocal(Math.floor(ms / 1000) * 1000).replace("T", " ");
    if (field === "local_ms") return iso(v);
    if (field === "utc_ms") return `${iso(v)} UTC`;
    if (field === "uncertainty_ms") return `± ${(v / 1000).toLocaleString("de-DE")} s`;
    if (field === "at_media_ms") return `${(v / 1000).toLocaleString("de-DE")} s`;
  }
  const s = typeof v === "string" ? v : JSON.stringify(v);
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}
