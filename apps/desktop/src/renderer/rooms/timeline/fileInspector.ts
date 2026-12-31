/**
 * What the sidebar of a file (`FileInspector`) sends and says as values: a time entered for the file, and its volume.
 * Pure functions; the components write the words. What the room “Material” says of a file's place and evidence as
 * well comes from `files`.
 */
import type { VolumeSetting } from "@feldspur/core/volume";
import type { SourceView, TimeEvidenceInput } from "../../../shared/api.ts";
import { toMediaPosition } from "../../../shared/duration-digits.ts";
import { isRecording } from "../../files/index.ts";
import { toIntlLocale } from "../../i18n/index.ts";
import type { ObservedTimePrecision } from "./observedTimePrecision.ts";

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
  const typedTimeEvidence = {
    sourceId: source.id,
    plainTimeString: observedPlainTimeString.trim(),
    precision,
    note: "",
  };
  return isRecording(source)
    ? { ...typedTimeEvidence, evidenceKind: "spoken", atMediaPosition: toMediaPosition(atMediaMs) }
    : { ...typedTimeEvidence, evidenceKind: "manual", atMediaPosition: "", origin: "read", syncDevice: false };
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
