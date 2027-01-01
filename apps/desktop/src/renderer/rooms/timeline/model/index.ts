/** Door of `model`: what the room “Zeitachse” knows, as types and pure functions, without React, store or playback. */
export {
  ANCHOR_POINT_KINDS,
  ANCHOR_PRECISION_UNCERTAINTY_MS,
  type AnchorPoint,
  type AnchorPointKind,
  type AnchorPrecision,
  createObservedTimeEvidenceInput,
  findDeviceClockFiles,
  findLikelyReferencePoint,
  findObservedTimeSenseOfFile,
  findReferenceRecordings,
  getAnchorOffsetMs,
  getAnchorOffsetMsFromObservedTime,
  getDeviceClockPlainDateTimeMs,
  getReferencePlainDateTimeMs,
  type ObservedTimeSense,
  SMALLEST_SHOWN_ANCHOR_OFFSET_MS,
  type StoredAnchorPoint,
  toAnchorInput,
} from "./anchorPoints.ts";
export { type AnchorRefinement, findAnchorRefinement } from "./anchorRefinement.ts";
export { findAnchorPlainDateTimeMs, findDeviceAnchor, hasOtherAnchorForSameDevice } from "./anchors.ts";
export { createTimeEvidenceInput } from "./createTimeEvidenceInput.ts";
export { OBSERVED_TIME_PRECISION_UNCERTAINTY_MS, type ObservedTimePrecision } from "./observedTimePrecision.ts";
export type { RememberedViewport } from "./rememberedViewport.ts";
export type { PendingAnchor, TaskPanelFlow } from "./taskPanelFlow.ts";
export {
  type AnchorPointPlacement,
  findItemIdForKey,
  getTracks,
  isItemMoveKey,
  type TimelineItem,
  type Track,
} from "./tracks.ts";
