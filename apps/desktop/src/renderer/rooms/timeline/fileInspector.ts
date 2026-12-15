/**
 * What the sidebar of a file (`FileInspector`) says about it, as values: which file its place hangs on, and
 * what each piece of its time evidence states. Pure functions over the file's `SourceRow`; the components write the words.
 */
import type { EvidenceRow, SourceRow } from "../../../shared/api.ts";

/** The file another one hangs on, by what its place rests on: the recording it continues, or the page it shows. */
export function findBasisFile(source: SourceRow, sources: readonly SourceRow[]): SourceRow | null {
  const otherId =
    source.basisKind === "follows" ? source.continuesSourceId : source.basisKind === "part" ? source.partOf : null;
  return sources.find((candidate) => candidate.id === otherId) ?? null;
}

/**
 * What a piece of evidence states, for its line in the list: the time it names, and, for one read off the device's
 * clock, how far that clock is corrected. `null` when the view gives no comparison for it (a follow-up recording,
 * part of a page).
 */
export function getEvidenceTimes(evidence: EvidenceRow) {
  const { compare } = evidence;
  if (!compare) return null;
  return {
    observedPlainDateTimeMs: compare.evidencePlainDateTimeMs,
    /** How far the device's clock runs ahead (positive) of the true time; 0 for a time that is true already. */
    deviceClockOffsetMs: 0 - compare.correctionMs,
  };
}

/**
 * The evidence in the order of the list: the one the place rests on first, the others as the view lists them.
 * Switched-off evidence keeps its line: a line that moved when its switch was pressed would take the keyboard's focus
 * along out of sight (and React moving the focused element loses it).
 */
export function getEvidenceInListOrder(evidence: readonly EvidenceRow[]): EvidenceRow[] {
  return evidence.toSorted((a, b) => Number(b.chosen) - Number(a.chosen));
}
