import { type Envelope, getEnvelopePartShape } from "../../../../../../session/index.ts";
import { toCSSVars, usePaintedCanvas } from "../../../../../../ui/index.ts";
import { getEmptyViewFractions } from "../anchorRefinement.ts";
import type { DevicePixelSize } from "../waveforms/index.ts";
import { formatPercent } from "../../../../../../model/index.ts";
import styles from "./AnchorPlaceLane.module.css";

/** Properties of `AnchorPlaceLane`. */
export interface AnchorPlaceLaneProps {
  /** `null` while it is not known: the lane then stays empty. */
  envelope: Envelope | null;
  /** The part of the recording from the left to the right edge of the strip; it may reach beyond the file. */
  fromMediaMs: number;
  toMediaMs: number;
  /** The length of the file; `null` when not known. */
  durationMs: number | null;
  /** Whether this is the recording whose waveform is dragged: a line in the lower half, not a surface in the upper. */
  isDraggable: boolean;
  /** The size of the strip the lane is one half of. */
  stripSize: DevicePixelSize;
}

/** What `paintLane` paints and how. */
interface LanePainting {
  columnHeights: readonly (number | null)[];
  isDraggable: boolean;
  laneHeightPx: number;
  pixelRatio: number;
}

/** Width of the dragged recording's line, in CSS pixels. */
const LINE_WIDTH_CSS_PX = 1;

/**
 * The loudest spot ends this far below the upper edge of the lane, and silence this far above the lower, in CSS pixels.
 */
const LANE_MARGIN_CSS_PX = 2;

/**
 * One recording on the strip of the places (`AnchorPlaceStrip`): how loud it is over the whole stretch both share,
 * drawn as in the waveforms below, the one that stands still as a surface, the dragged one as a line; hatched where it
 * is not running. Not said to screen readers.
 */
export function AnchorPlaceLane(props: AnchorPlaceLaneProps) {
  const { envelope, fromMediaMs, toMediaMs, durationMs, isDraggable, stripSize } = props;
  const { emptyBeforeStartViewFraction, emptyAfterEndViewFraction } = getEmptyViewFractions(
    (fromMediaMs + toMediaMs) / 2,
    toMediaMs - fromMediaMs,
    durationMs,
  );
  const { widthPx, pixelRatio } = stripSize;
  const laneHeightPx = Math.round(stripSize.heightPx / 2);
  const columnHeights = envelope
    ? getEnvelopePartShape(envelope, { fromMediaMs, toMediaMs, columnCount: widthPx })
    : null;
  const canvasRef = usePaintedCanvas((canvasElement, renderingContext) => {
    if (columnHeights)
      paintLane(canvasElement, renderingContext, { columnHeights, isDraggable, laneHeightPx, pixelRatio });
  });
  return (
    <div className={styles.anchorPlaceLane} data-draggable={isDraggable || undefined}>
      <div
        className={styles.outsideRecording}
        style={toCSSVars({ "outside-strip-fraction": formatPercent(emptyBeforeStartViewFraction) })}
        hidden={emptyBeforeStartViewFraction === 0}
      />
      <div
        className={styles.outsideRecording}
        data-after-end
        style={toCSSVars({ "outside-strip-fraction": formatPercent(emptyAfterEndViewFraction) })}
        hidden={emptyAfterEndViewFraction === 0}
      />
      {columnHeights && (
        <canvas ref={canvasRef} className={styles.picture} width={widthPx} height={laneHeightPx} aria-hidden="true" />
      )}
    </div>
  );
}

/** Paints a lane in the canvas's text color: a surface that stands on the lower edge, or a line. */
function paintLane(
  canvasElement: HTMLCanvasElement,
  renderingContext: CanvasRenderingContext2D,
  { columnHeights, isDraggable, laneHeightPx, pixelRatio }: LanePainting,
): void {
  const marginPx = LANE_MARGIN_CSS_PX * pixelRatio;
  const getTopPx = (columnHeight: number) =>
    laneHeightPx - marginPx - columnHeight * Math.max(0, laneHeightPx - 2 * marginPx);
  renderingContext.clearRect(0, 0, canvasElement.width, canvasElement.height);
  renderingContext.fillStyle = renderingContext.strokeStyle = getComputedStyle(canvasElement).color;
  if (!isDraggable) {
    columnHeights.forEach((columnHeight, xPx) => {
      if (columnHeight !== null) renderingContext.fillRect(xPx, getTopPx(columnHeight), 1, laneHeightPx);
    });
    return;
  }
  renderingContext.lineWidth = LINE_WIDTH_CSS_PX * pixelRatio;
  renderingContext.lineJoin = "bevel";
  renderingContext.beginPath();
  columnHeights.forEach((columnHeight, xPx) => {
    if (columnHeight === null) return;
    // Starts the line where the recording starts, too: a canvas draws no line to the first point of a path.
    renderingContext.lineTo(xPx + 0.5, getTopPx(columnHeight));
  });
  renderingContext.stroke();
}
