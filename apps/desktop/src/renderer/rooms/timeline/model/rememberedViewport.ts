/**
 * Zoom and scroll position of the time axis when the room was last left: the room's store keeps them, the viewport
 * starts from them.
 */

/** What of the viewport is worth keeping when the room is left and opened again. */
export interface RememberedViewport {
  /** The zoom in pixels per minute; `null` while the whole axis fits and shall keep fitting. */
  pxPerMinute: number | null;
  /**
   * The moment at the left edge of the visible part. A moment and not a fraction of the axis, so it stays put when the
   * axis spans another stretch by the time the room opens again.
   */
  startPlainDateTimeMs: number;
}
