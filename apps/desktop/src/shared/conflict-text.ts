/**
 * Texts about conflicts between time evidence, the same for main process (log) and UI. One state, one word:
 * “Widerspruch” (conflict), “deutlich” (clear), “stark” (strong), “Rundung” (rounding), “entschieden” (resolved).
 *
 * The main process uses them to write the sentence of a decision and the labels in the history
 * (`apps/desktop/src/main/edits.ts`, `main/ipc/sync.ts`), the UI for the badges and explanations on the time evidence
 * (`apps/desktop/src/renderer/inspector/`, `renderer/review/`). The verdicts themselves (`verdict`) are made by
 * `packages/core/src/resolve.ts`.
 */
import { formatDuration } from "@feldspur/core/time";
import type { ConflictSeverity, EvidenceComparison } from "@feldspur/core/resolve";

/** Kind of evidence as the subject of a sentence, with the matching verb (“Metadaten gelten”, “Dateiname gilt”). */
const KIND_SUBJECT: Record<string, [string, string]> = {
  metadata: ["Metadaten", "gelten"],
  filename: ["Dateiname", "gilt"],
  spoken: ["Angesagte Uhrzeit", "gilt"],
  anchor: ["Anker", "gilt"],
  manual: ["Handeingabe", "gilt"],
  checked: ["Bisherige Entscheidung", "gilt"],
};
/** Kind of evidence as a word (“Metadaten”); unknown kinds stay as they are. */
export const getKindName = (kind: string) => KIND_SUBJECT[kind]?.[0] ?? kind;
/** Verb matching the kind: “Metadaten widersprechen”, “Dateiname widerspricht”. */
export const formatKindVerb = (kind: string, singular: string, plural: string) =>
  KIND_SUBJECT[kind]?.[1] === "gelten" ? plural : singular;
/** “Metadaten gelten”, “Dateiname gilt”: the core of a decision's sentence. */
export const formatKindHolds = (kind: string) => (KIND_SUBJECT[kind] ? KIND_SUBJECT[kind].join(" ") : `${kind} gilt`);

/** Strength of a conflict in words (strong from 5 minutes, see the handbook, “Widerspruch”). */
export const SEVERITY_TEXT: Record<ConflictSeverity, string> = { clear: "deutlich", strong: "stark" };

/** Distance with sign for badges (“+13:23”, “−1 Tag 2:00:00”). */
export const formatSigned = (differenceMs: number) => formatDuration(differenceMs, { sign: true });
/** Distance without sign for sentences (“liegen 13:23 auseinander”). */
export const formatUnsigned = (differenceMs: number) => formatDuration(Math.abs(differenceMs));

/** Short verdict for an evidence badge. */
export function formatVerdictBadge(comparison: EvidenceComparison, decided = false): string {
  if (!comparison.enabled) return "abgeschaltet";
  switch (comparison.verdict) {
    case "chosen":
      return "verwendet";
    case "agrees":
      return comparison.convertedFromUtc ? "passt · aus UTC umgerechnet" : "passt";
    case "rounding":
      return `Rundung (${formatSigned(comparison.differenceMs)})`;
    case "unsynced":
      return "Uhr nicht abgeglichen";
    case "conflict":
      return `widerspricht ${formatSigned(comparison.differenceMs)}${decided ? " · entschieden" : ""}`;
  }
}

/** Explanation for the badge (tooltip): why something is not a conflict. */
export function formatVerdictHelp(comparison: EvidenceComparison): string {
  switch (comparison.verdict) {
    case "agrees":
      return "Liegt im Rahmen der Genauigkeit beider Angaben.";
    case "rounding":
      return "Knapp über der Genauigkeit, typisch für Rundung (z. B. ein Dateiname, der nur die Minute nennt). Kein Widerspruch.";
    case "unsynced":
      return "Die Geräteuhr ist noch nicht abgeglichen. Ein Abstand zur echten Zeit ist dann zu erwarten, kein Widerspruch.";
    case "conflict":
      return `Weiter entfernt, als die Genauigkeit beider Angaben erklärt (erlaubt ± ${formatUnsigned(comparison.allowedMs)}).`;
    default:
      return "";
  }
}

/** “1 Stunde”, “2 Stunden”, “5:30 Stunden” for round offsets. */
export function formatHours(offsetMs: number): string {
  const totalMinutes = Math.round(Math.abs(offsetMs) / 60_000 / 15) * 15;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (!minutes) return hours === 1 ? "1 Stunde" : `${hours} Stunden`;
  return `${hours}:${String(minutes).padStart(2, "0")} Stunden`;
}
