/**
 * The change log in the words of the UI: names of areas, fields, kinds of change and steps without a label of their
 * own, and its values. Keyed by the value lists of `apps/desktop/src/shared/changelog.ts`, which also hold the German
 * names of the CSV output, so that a new table or field fails the type check here as well.
 *
 * The label a step was recorded with (`handleUndoableChange(…, "Zeile geändert", …)`) is stored in the project file in
 * German and shown as it is.
 */
import type { I18n, MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { ChangeEntry, ChangeStep, EvidenceKind } from "@feldspur/core";
import {
  type ChangeLogValue,
  getUnlabelledStepKind,
  isLabelledField,
  isLoggedTable,
  type LabelledField,
  type LoggedTable,
  type StoredDecision,
  type UnlabelledStepKind,
} from "../../shared/changelog.ts";
import { formatDurationDigitsWithDays, formatSecondsDigits } from "./format.ts";

/** Names of the tables as “Bereich” (area) of a change. */
const TABLE_TEXT = {
  // lingui-set comment="Change log: name of the area of the project a change was made in"
  project_meta: msg`Projekt`,
  sessions: msg`Einsatz`,
  persons: msg`Person`,
  devices: msg`Gerät`,
  sources: msg`Quelle`,
  time_evidence: msg`Zeitbeleg`,
  sync_anchors: msg`Anker`,
  diary_entries: msg`Tagebucheintrag`,
  transcript_lines: msg`Mitschrift`,
  source_notes: msg`Notiz`,
  episode_edits: msg`Episoden-Anpassung`,
  session_persons: msg`Forschende im Feld`,
  scan_pages: msg`Scanseite`,
  // lingui-reset
} as const satisfies Record<LoggedTable, MessageDescriptor>;

/** Names of the fields that occur frequently; others stay as in the project file. */
const FIELD_TEXT = {
  // lingui-set comment="Change log: name of a changed field, in front of its value before and after"
  source_kind: msg`Art`,
  evidence_kind: msg`Art`,
  kind: msg`Art`,
  clock: msg`Uhr`,
  plain_date_time_ms: msg`Zeit (Geräteuhr)`,
  epoch_ms: msg`Zeit (UTC)`,
  at_media_ms: msg`Stelle in der Datei`,
  is_date_unknown: msg({
    comment:
      "Field in the change log: only the time of day of a piece of time evidence was typed, before anyone knew the date of the session",
    message: "Datum unbekannt",
  }),
  uncertainty_ms: msg`Genauigkeit`,
  detail: msg`Angabe`,
  raw: msg`Rohwert`,
  enabled: msg`eingeschaltet`,
  decision: msg`Entscheidung`,
  source_id: msg`Quelle`,
  label: msg`Beschriftung`,
  offset_ms: msg`Uhrabweichung`,
  timestamps_are_utc: msg`Zeitstempel in UTC`,
  is_date_following_material: msg`Datum aus dem Material`,
  matching_sharp_sound_count: msg`Passende Klatscher`,
  own_diary_page_label: msg`Seite im Tagebuch`,
  is_scan_spread: msg`Doppelseite`,
  has_no_diary_entry: msg`Kein Eintrag`,
  rotation_degrees: msg`Gedreht`,
  is_end_confirmed: msg`Eintrag endet hier`,
  is_transcribed: msg`Abgetippt`,
  is_unread_import: msg`Importierte Zeile noch nicht gelesen`,
  // lingui-reset
} as const satisfies Record<LabelledField, MessageDescriptor>;

/** What happened to a row, behind the name of its area (“Zeitbeleg angelegt”). */
const OP_TEXT = {
  // lingui-set comment="Change log: what happened to a row, behind the name of its area, as in “Zeitbeleg angelegt”"
  insert: msg`angelegt`,
  update: msg`geändert`,
  delete: msg`gelöscht`,
  // lingui-reset
} as const satisfies Record<ChangeEntry["op"], MessageDescriptor>;

/** Names of steps without a label of their own, after what they changed. */
const UNLABELLED_STEP_TEXT = {
  // lingui-set comment="Change log: name of a step that was not made by hand, after what it changed"
  filesCollected: msg`Dateien eingesammelt`,
  anchorsProposed: msg`Anker vorgeschlagen`,
  changedAutomatically: msg`Automatisch geändert`,
  // lingui-reset
} as const satisfies Record<UnlabelledStepKind, MessageDescriptor>;

/** Kinds of time evidence as a decision lists what it weighed. */
const EVIDENCE_KIND_TEXT = {
  // lingui-set comment="Change log: kind of a time evidence that was weighed when a conflict was decided"
  metadata: msg`Metadaten`,
  filename: msg`Dateiname`,
  spoken: msg`angesagt`,
  anchor: msg`Anker`,
  manual: msg`von Hand`,
  checked: msg`geprüft`,
  // lingui-reset
} as const satisfies Record<EvidenceKind, MessageDescriptor>;

/** The name of a step: the label it was recorded with, or the name for what it changed. */
export function formatStepName(step: Pick<ChangeStep, "label" | "changes">, i18n: I18n): string {
  return step.label || i18n._(UNLABELLED_STEP_TEXT[getUnlabelledStepKind(step.changes)]);
}

/** What happened to a row: “Zeitbeleg angelegt”; a table without a name is written as in the project file. */
export function formatRowChange(change: Pick<ChangeEntry, "table" | "op">, i18n: I18n): string {
  const tableName = isLoggedTable(change.table) ? i18n._(TABLE_TEXT[change.table]) : change.table;
  return `${tableName} ${i18n._(OP_TEXT[change.op])}`;
}

/** The name of a field; a field without a name is written as in the project file. */
export function formatFieldName(field: string, i18n: I18n): string {
  return isLabelledField(field) ? i18n._(FIELD_TEXT[field]) : field;
}

/** A value of the log in the UI's language (see `getChangeLogValue`); empty as “—”. */
export function formatChangeLogValue(shownValue: ChangeLogValue, i18n: I18n): string {
  switch (shownValue.kind) {
    case "empty":
      return "—";
    case "plainDateTime":
      return shownValue.dateTimeString;
    case "utcDateTime": {
      const { dateTimeString } = shownValue;
      return i18n._(
        msg({ comment: "Change log: a moment in UTC, like 2026-09-14 08:40:50", message: `${dateTimeString} UTC` }),
      );
    }
    case "uncertainty": {
      const seconds = formatSecondsDigits(shownValue.durationMs, i18n.locale);
      return i18n._(msg({ comment: "Change log: how exact a time is, in seconds", message: `± ${seconds} s` }));
    }
    case "mediaPosition": {
      const seconds = formatSecondsDigits(shownValue.atMediaMs, i18n.locale);
      return i18n._(
        msg({ comment: "Change log: a position in a file, in seconds from its start", message: `${seconds} s` }),
      );
    }
    case "decision":
      return formatDecision(shownValue.decision, i18n);
    case "text":
      return shownValue.text;
  }
}

/** A decision: what was weighed, each with how far off it was, and the reason, if one was typed. */
function formatDecision(decision: StoredDecision, i18n: I18n): string {
  const seenEvidence =
    decision.seen
      .map(({ evidenceKind, differenceMs }) => {
        const evidenceKindName = isNamedEvidenceKind(evidenceKind)
          ? i18n._(EVIDENCE_KIND_TEXT[evidenceKind])
          : evidenceKind;
        return `${evidenceKindName} ${formatSignedDuration(differenceMs, i18n.locale)}`;
      })
      .join(" · ") ||
    i18n._(
      msg({
        comment: "Change log: a conflict was decided with no other time evidence",
        message: "keine weiteren Belege",
      }),
    );
  const { reason } = decision;
  return reason
    ? i18n._(
        msg({
          comment:
            "Change log: a decided conflict; {seenEvidence}: the time evidence weighed, like “Metadaten +0:04 · angesagt ±0”; {reason}: typed by the researcher",
          message: `Stand beim Entscheiden: ${seenEvidence}; Begründung: ${reason}`,
        }),
      )
    : i18n._(
        msg({
          comment:
            "Change log: a decided conflict; {seenEvidence}: the time evidence weighed, like “Metadaten +0:04 · angesagt ±0”",
          message: `Stand beim Entscheiden: ${seenEvidence}`,
        }),
      );
}

/** Is the stored kind one of the kinds with a name? Older files may hold others. */
function isNamedEvidenceKind(evidenceKind: string): evidenceKind is EvidenceKind {
  return Object.hasOwn(EVIDENCE_KIND_TEXT, evidenceKind);
}

/** A duration with its sign, as a decision lists how far off a time evidence was: “+0:04”, “−1 Tag 0:12”, “±0”. */
function formatSignedDuration(durationMs: number, locale: string): string {
  if (durationMs === 0) return "±0";
  return `${durationMs < 0 ? "−" : "+"}${formatDurationDigitsWithDays(durationMs, locale)}`;
}
