/**
 * What the sidebar of a file (`FileInspector`) says about it, as values: which file its place hangs on, and
 * what each piece of its time evidence states. Pure functions over the file's row; the components write the words.
 */
import type { EvidenceRow, SourceRow } from "../../../shared/api.ts";

/** The file another one hangs on, by what its place rests on: the recording it continues, or the page it shows. */
export function findBasisFile(row: SourceRow, rows: readonly SourceRow[]): SourceRow | null {
  const otherId = row.basisKind === "follows" ? row.continuesSourceId : row.basisKind === "part" ? row.partOf : null;
  return rows.find((candidate) => candidate.id === otherId) ?? null;
}

/**
 * What a piece of evidence states, for its line in the list: the time it names, and, for one read off the device's
 * clock, how far that clock is corrected. `null` when the view gives no comparison for it (a follow-up recording,
 * part of a page).
 */
export function getEvidenceStatement(evidence: EvidenceRow) {
  const { compare } = evidence;
  if (!compare) return null;
  return {
    statedPlainDateTimeMs: compare.evidencePlainDateTimeMs,
    /** How far the device's clock runs ahead (positive) of the true time; 0 for a time that is true already. */
    deviceClockOffsetMs: 0 - compare.correctionMs,
  };
}

/** The evidence in the order of the list: the one the place rests on first, then switched on, then switched off. */
export function getEvidenceInListOrder(evidence: readonly EvidenceRow[]): EvidenceRow[] {
  const getRank = (item: EvidenceRow) => (item.chosen ? 0 : item.enabled ? 1 : 2);
  return evidence.toSorted((a, b) => getRank(a) - getRank(b));
}
