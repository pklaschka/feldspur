import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { WaveformScale } from "@feldspur/core/waveform";
import { getWaveformPeaksQuery, usePlatform } from "../../platform/index.ts";
import { toCSSVars, usePaintedCanvas } from "../../ui/index.ts";
import { formatPercent } from "../../session/index.ts";
import {
  WAVEFORM_PICTURE_OVERSCAN_FACTOR,
  getPictureMediaRange,
  type getWaveformPictureSize,
} from "./anchorRefinement.ts";
import { fillNarrowDips, getWaveformShape } from "./waveformShape.ts";
import styles from "./WaveformPicture.module.css";

/** Properties of `WaveformPicture`. */
export interface WaveformPictureProps {
  sourceId: string;
  /** The point of the recording under the middle of the area, in ms from the start of the file. */
  pointMediaMs: number;
  /** How much time the area shows from edge to edge. */
  visibleDurationMs: number;
  scale: WaveformScale;
  /** Whether this is the waveform that is dragged: it is drawn as an outline, the one that stands still as a surface. */
  isMoved: boolean;
  /** How many pixels the picture has (`getWaveformPictureSize`). */
  pictureSize: ReturnType<typeof getWaveformPictureSize>;
}

/** How opaque the filled waveform is: the line of the moment and the outline of the other one stay readable on it. */
const FILL_OPACITY = 0.55;
/** Width of the outline of the dragged waveform, in CSS pixels. */
const OUTLINE_WIDTH_CSS_PX = 1.5;
/** Dips narrower than this are filled (`fillNarrowDips`), in CSS pixels: about what a hand can set the outline to. */
const FILLED_DIP_WIDTH_CSS_PX = 7;
/** The waveform's loudest column ends this far from the edge of the area, in CSS pixels. */
const EDGE_MARGIN_CSS_PX = 4;

/**
 * One of the two waveforms of fine alignment, laid over the other in the same area: the sound of a recording around a
 * point, the point in the middle. Both stand on the same middle line and swing the same way, up and down alike: the
 * one that stands still is a filled surface, the dragged one an outline without a filling. So lying right can be seen,
 * the outline then runs along the edge of the surface, and the two are told apart by their form and not by colour
 * alone. The peaks are decoded from the file for
 * just this part, a column per device pixel. The picture is drawn once over five times the visible stretch and
 * shifted by the style sheet as the point moves, so dragging draws nothing anew; only a move by a whole view fetches
 * the next part. Fills what it lies in, which must be positioned. Not said to screen readers; the captions and the
 * slider's value are.
 */
export function WaveformPicture(props: WaveformPictureProps) {
  const { sourceId, pointMediaMs, visibleDurationMs, scale, isMoved } = props;
  const { columnCount, heightPx } = props.pictureSize;
  const platform = usePlatform();
  const { startMediaMs, pictureDurationMs } = getPictureMediaRange(pointMediaMs, visibleDurationMs);
  const peaksQuery = useQuery({
    ...getWaveformPeaksQuery(platform, sourceId, {
      fromMediaMs: Math.max(0, startMediaMs),
      toMediaMs: startMediaMs + pictureDurationMs,
      bucketCount: columnCount,
    }),
    // While the next part loads, the last one stays in place (its peaks say where they lie), so the waveform does not
    // blink away as it is dragged across a step.
    placeholderData: keepPreviousData,
  });
  const peaks = peaksQuery.data ?? null;
  // Built from the two numbers, not handed on from `getPictureMediaRange`, whose result is new with every move: so the
  // React Compiler keeps the shape, and the picture is drawn anew only when its part of the file, the peaks, the
  // scale or its size change.
  const waveformShape = getWaveformShape(peaks, { startMediaMs, pictureDurationMs }, columnCount, scale);
  const canvasRef = usePaintedCanvas((canvasElement, renderingContext) =>
    paintWaveformShape(canvasElement, renderingContext, { waveformShape, isMoved, heightPx }),
  );
  // How far the point lies from the middle of the picture, as a fraction of the picture's width.
  const pictureShiftFraction = (pointMediaMs - (startMediaMs + pictureDurationMs / 2)) / pictureDurationMs;
  return (
    <canvas
      ref={canvasRef}
      className={styles.waveformPicture}
      data-moved={isMoved || undefined}
      style={toCSSVars({
        "picture-shift": formatPercent(-pictureShiftFraction),
        "waveform-picture-overscan-factor": String(WAVEFORM_PICTURE_OVERSCAN_FACTOR),
      })}
      width={columnCount}
      height={heightPx}
      aria-hidden="true"
    />
  );
}

/**
 * Paints a waveform onto its canvas, in the colour the style sheet gives the canvas as its text colour (a canvas
 * cannot read a CSS variable by itself), mirrored at the middle: as a surface, or as an outline.
 *
 * @param props.waveformShape How high the waveform stands in each pixel column of the canvas, 0 … 1
 *   (`getWaveformShape`).
 * @param props.isMoved The dragged waveform is the outline, the one that stands still the surface.
 */
function paintWaveformShape(
  canvasElement: HTMLCanvasElement,
  renderingContext: CanvasRenderingContext2D,
  { waveformShape, isMoved, heightPx }: { waveformShape: Float32Array; isMoved: boolean; heightPx: number },
): void {
  const widthPx = canvasElement.width;
  // Canvas pixels per CSS pixel, from the element as it is laid out; 1 where it is not.
  const verticalPixelRatio = canvasElement.clientHeight > 0 ? heightPx / canvasElement.clientHeight : 1;
  const horizontalPixelRatio = canvasElement.clientWidth > 0 ? widthPx / canvasElement.clientWidth : 1;
  const middlePx = heightPx / 2;
  const fullHeightPx = middlePx - EDGE_MARGIN_CSS_PX * verticalPixelRatio;
  const envelope = fillNarrowDips(waveformShape, FILLED_DIP_WIDTH_CSS_PX * horizontalPixelRatio);
  renderingContext.clearRect(0, 0, widthPx, heightPx);
  renderingContext.fillStyle = renderingContext.strokeStyle = getComputedStyle(canvasElement).color;
  if (!isMoved) {
    renderingContext.globalAlpha = FILL_OPACITY;
    envelope.forEach((level, column) => {
      const levelPx = level * fullHeightPx;
      if (level > 0) renderingContext.fillRect(column, middlePx - levelPx, 1, 2 * levelPx);
    });
    return;
  }
  renderingContext.globalAlpha = 1;
  renderingContext.lineWidth = OUTLINE_WIDTH_CSS_PX * verticalPixelRatio;
  renderingContext.lineJoin = "round";
  for (const swingDirection of [-1, 1]) {
    renderingContext.beginPath();
    envelope.forEach((level, column) => {
      renderingContext.lineTo(column + 0.5, middlePx + swingDirection * level * fullHeightPx);
    });
    renderingContext.stroke();
  }
}
