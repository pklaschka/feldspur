/**
 * What a file's place on the timeline rests on, as values: which file it hangs on, and what each piece of its time
 * evidence states. Pure functions over the file's `SourceView`; `FilePlacement` and `EvidenceList` write the words.
 */
import { toPlainTimeString } from "@feldspur/core/time";
import type { EvidenceView, SourceView } from "../../shared/api/index.ts";

/** The file another one hangs on, by what its place rests on: the recording it continues, or the page it shows. */
export function findBasisFile(source: SourceView, sources: readonly SourceView[]): SourceView | null {
  const otherId =
    source.placementBasisKind === "follows"
      ? source.continuesSourceId
      : source.placementBasisKind === "mainImage"
        ? source.mainImageId
        : null;
  return sources.find((candidate) => candidate.id === otherId) ?? null;
}

/**
 * What a piece of evidence states, for its line in the list: the time it names, and, for one read off the device's
 * clock, how far that clock is corrected. `null` when the view gives no comparison for it (a follow-up recording,
 * part of a page).
 */
export function getEvidenceTimes(evidence: EvidenceView) {
  const { compare } = evidence;
  if (!compare) return null;
  return {
    observedPlainDateTimeMs: compare.evidencePlainDateTimeMs,
    /** How far the device's clock runs ahead (positive) of the true time; 0 for a time that is true already. */
    deviceClockOffsetMs: 0 - compare.correctionMs,
  };
}

/**
 * Whether a piece of time evidence was entered by someone, by hand or as said or shown in a recording: only that can be
 * deleted, while evidence read from the file can be switched off. A check (= „geprüft“) is taken back in “Zu
 * entscheiden”.
 */
export function isEnteredTimeEvidence({ evidenceKind }: EvidenceView): boolean {
  return evidenceKind === "manual" || evidenceKind === "spoken";
}

/** The time of day a piece of entered evidence names, “11:05:00”; as it was typed where the view compares nothing. */
export function getEnteredPlainTimeString(evidence: EvidenceView): string {
  const evidenceTimes = getEvidenceTimes(evidence);
  return evidenceTimes ? toPlainTimeString(evidenceTimes.observedPlainDateTimeMs) : evidence.raw;
}

/**
 * The evidence in the order of the list: the one the place rests on first, the others as the view lists them.
 * Switched-off evidence keeps its line: a line that moved when its switch was pressed would take the keyboard's focus
 * along out of sight (and React moving the focused element loses it).
 */
export function getEvidenceInListOrder(evidence: readonly EvidenceView[]): EvidenceView[] {
  return evidence.toSorted((a, b) => Number(b.chosen) - Number(a.chosen));
}
