/** Door of `axis`: zoom, scrolling, ruler and episodes of the time axis, and the preview of files that would move. */
export {
  areAxisPartsTouching,
  type AxisPart,
  clampPxPerMinute,
  findMiddleOfAllInSight,
  getAxisFractionAtScrollLeft,
  getAxisWidthPx,
  getLaidOutPart,
  getPxPerMinuteAtSliderFraction,
  getScrollablePart,
  getScrolledFraction,
  getScrollLeftPx,
  getViewportStartAxisFraction,
  getWheelZoomFactor,
  getZoomRange,
  type KeptAxisFraction,
  toSliderFraction,
  WHOLE_AXIS_PART,
  type ZoomRange,
} from "./axis.ts";
export {
  clampEdgePlainDateTimeMs,
  findEdgeStepDurationMs,
  getEdgePlainDateTimeMs,
  getShownEpisode,
  type MovingEdge,
} from "./episodes.ts";
export { findPlainTimeInAxisRange } from "./findPlainTimeInAxisRange.ts";
export { getOccupiedRange } from "./occupiedRange.ts";
export {
  getJustSyncedPlacementPreview,
  getPendingAnchorPlacementPreview,
  getPreviousStartAxisFractionByItemId,
  type GhostPlacement,
  type TrackItemGhost,
  type TrackPlacementPreview,
} from "./placementPreview.ts";
export {
  formatRulerTick,
  getDrawnTickBlocks,
  getRulerTicks,
  getTickBlockRange,
  getTickStep,
  type TickBlocks,
  type TickStep,
} from "./ruler.ts";
