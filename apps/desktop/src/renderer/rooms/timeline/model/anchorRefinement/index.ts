/** Door of `anchorRefinement`: the reckoning of fine alignment (“Feinabgleich”). */
export {
  type AnchorPlaceEnvelopes,
  type AnchorPlaceFrame,
  type AnchorPlaceRange,
  clampAnchorPlaceOffsetMs,
  findAnchorPlaceLimits,
  getAnchorPlaceFrame,
  getAnchorPlaceStripRange,
  getMediaRangeOfPlaces,
  getPlaceOffsetMsAtStripFraction,
  getStripFraction,
} from "./anchorPlace.ts";
export { type AnchorRefinement, findAnchorRefinement, findRefinementById } from "./anchorRefinement.ts";
export { getRefinementTicks } from "./anchorRefinementTicks.ts";
export { findLoudSpotNear, getLoudSpotPeakPlaceOffsetMs, type LoudSpot, PEAK_BUCKET_COUNT } from "./loudSpot.ts";
export {
  getDraftMovedByHand,
  getDraftUncertaintyMs,
  getDraftWithMatch,
  getDraftWithPlace,
  hasUnsavedAnchorChanges,
  REFINEMENT_OFFSET_BASES,
  REFINEMENT_STEPS,
  type RefinementDraft,
  UNCHANGED_REFINEMENT_DRAFT,
} from "./refinementDraft.ts";
export {
  clampRefinementOffsetMs,
  findRecordingEdgeInView,
  getAnchorRefinementAtPlace,
  getEmptyViewFractions,
  getRefinedAnchorOffsetMs,
  getRefinedDeviceClockMediaMs,
  getRefinementOffsetLimits,
  getRefinementStereoPair,
  isRefinedPointInFile,
  isWaveformMoved,
  LISTEN_DURATION_MS,
  type RecordingEdge,
  toRefinedAnchorInput,
  VISIBLE_DURATIONS_MS,
  type VisibleDuration,
} from "./refinementOffset.ts";
export { getWaveformShape, type WaveformShape } from "./waveformShape.ts";
export {
  getReachableMediaRange,
  getTilePeakCount,
  getWaveformTileRanges,
  type MediaRange,
  overlapsMediaRange,
} from "./waveformTiles.ts";
