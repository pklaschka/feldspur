/**
 * What the sidebar of a file (`FileInspector`) says about it, as values: which file its place hangs on, and
 * what each piece of its time evidence states. Pure functions over the file's `SourceView`; the components write the
 * words.
 */
import type { VolumeSetting } from "@feldspur/core/volume";
import type { EvidenceView, SourceView, TimeEvidenceInput } from "../../../shared/api.ts";
import { toIntlLocale } from "../../i18n/index.ts";
import { isRecording, toMediaPosition, type ObservedTimePrecision } from "./anchorPoints.ts";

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
 * The evidence in the order of the list: the one the place rests on first, the others as the view lists them.
 * Switched-off evidence keeps its line: a line that moved when its switch was pressed would take the keyboard's focus
 * along out of sight (and React moving the focused element loses it).
 */
export function getEvidenceInListOrder(evidence: readonly EvidenceView[]): EvidenceView[] {
  return evidence.toSorted((a, b) => Number(b.chosen) - Number(a.chosen));
}

/**
 * A time entered for a file in its sidebar, as the main process takes it. In a recording it is a time said or shown
 * at a point (`spoken`); any other file gets the time as read by the person (`manual`). Only this file moves: the
 * device's clock is set with an anchor.
 */
export function createTimeEvidenceInput(
  source: SourceView,
  atMediaMs: number,
  observedPlainTimeString: string,
  precision: ObservedTimePrecision,
): TimeEvidenceInput {
  const typedTime = { sourceId: source.id, plainTimeString: observedPlainTimeString.trim(), precision, note: "" };
  return isRecording(source)
    ? { ...typedTime, evidenceKind: "spoken", atMediaPosition: toMediaPosition(atMediaMs) }
    : { ...typedTime, evidenceKind: "manual", atMediaPosition: "", origin: "read", syncDevice: false };
}

/** Whether a file takes a time of day as evidence: not a diary page, whose time is the noted-at time of its entries. */
export function acceptsTimeEvidence(source: Pick<SourceView, "sourceKind" | "mainImageId">): boolean {
  return source.sourceKind !== "diary" && !source.mainImageId;
}

/** A gain in words: “+4,5 dB”, “−3 dB”, “0 dB”. */
export function formatGainDb(gainDb: number, locale: string): string {
  const digits = new Intl.NumberFormat(toIntlLocale(locale), { signDisplay: "exceptZero", maximumFractionDigits: 1 });
  return `${digits.format(gainDb)} dB`;
}

/** The volume setting of a file with some of its three parts changed, as `setVolumeSetting` takes it. */
export function getVolumeSettingWith(setting: VolumeSetting, change: Partial<VolumeSetting>): VolumeSetting {
  return { ...setting, ...change };
}
