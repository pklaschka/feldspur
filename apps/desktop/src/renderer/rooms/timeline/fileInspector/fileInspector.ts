/**
 * What the sidebar of a file (`FileInspector`) sends as values: a time entered for the file.
 * Pure functions; the components write the words. What the room “Material” says of a file's place and evidence as
 * well comes from `files`.
 */
import type { SourceView, TimeEvidenceInput } from "../../../../shared/api/index.ts";
import { toMediaPosition } from "../../../../shared/duration-digits.ts";
import { isRecording } from "../../../files/index.ts";
import type { ObservedTimePrecision } from "../observedTimePrecision.ts";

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
