import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { WaveformScale } from "@feldspur/core/waveform";
import { useEffect, useRef } from "react";
import { getWaveformPeaksQuery, usePlatform } from "../../platform/index.ts";
import { toCSSVars } from "../../ui/index.ts";
import { formatPercent } from "../../session/index.ts";
import {
  WAVEFORM_PICTURE_OVERSCAN_FACTOR,
  getPictureMediaRange,
  getWaveformShape,
  type getWaveformPictureSize,
} from "./anchorRefinement.ts";
import styles from "./WaveformPicture.module.css";

/** Matches when the window is dark; the colours of the waveforms differ between light and dark. */
const DARK_SCHEME_QUERY = "(prefers-color-scheme: dark)";
/** How opaque the filled half of a waveform is: the lines of the moment and of the other waveform stay readable on it. */
const FILL_OPACITY = 0.5;
/** Width of the line that traces a waveform in the other waveform's half, in CSS pixels. */
const OUTLINE_WIDTH_CSS_PX = 1.5;
/** The waveform's loudest column ends this far from the edge of the area, in CSS pixels. */
const EDGE_MARGIN_CSS_PX = 4;

/** Properties of `WaveformPicture`. */
export interface WaveformPictureProps {
  sourceId: string;
  /** The point of the recording under the middle of the area, in ms from the start of the file. */
  pointMediaMs: number;
  /** How much time the area shows from edge to edge. */
  visibleDurationMs: number;
  scale: WaveformScale;
  /**
   * Whether this is the waveform that is dragged: it is filled in the lower half and traced as a line in the upper
   * one, in the colour of what is moved. The waveform that stands still is filled above and traced below.
   */
  isMoved: boolean;
  /** How many pixels the picture has (`getWaveformPictureSize`). */
  pictureSize: ReturnType<typeof getWaveformPictureSize>;
}

/**
 * One of the two waveforms of fine alignment, laid over the other in the same area: the sound of a recording around a
 * point, the point in the middle. Each waveform is filled in its own half (the one that stands still above the middle,
 * the dragged one below) and traced as a line in the other's half, so every peak is seen twice against the other
 * waveform, and the two are told apart by their place and not by colour alone. The peaks are decoded from the file for
 * just this part, a column per device pixel. The picture is drawn once over five times the visible stretch and
 * shifted by the style sheet as the point moves, so dragging draws nothing anew; only a move by a whole view fetches
 * the next part. Fills what it lies in, which must be positioned. Not said to screen readers; the captions and the
 * slider's value are.
 */
export function WaveformPicture(props: WaveformPictureProps) {
  const { sourceId, pointMediaMs, visibleDurationMs, scale, isMoved } = props;
  const { columnCount, heightPx } = props.pictureSize;
  const platform = usePlatform();
  const canvas = useRef<HTMLCanvasElement>(null);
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
  // Paints the waveform's shape onto the canvas, and paints it again when the window turns dark or light: the colours
  // differ between the two, and the canvas does not follow the style sheet by itself.
  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    const paint = () => paintWaveformShape(element, context, waveformShape, isMoved);
    paint();
    const listening = new AbortController();
    matchMedia(DARK_SCHEME_QUERY).addEventListener("change", paint, { signal: listening.signal });
    return () => listening.abort();
  }, [waveformShape, isMoved, heightPx]);
  // How far the point lies from the middle of the picture, as a fraction of the picture's width.
  const pictureShiftFraction = (pointMediaMs - (startMediaMs + pictureDurationMs / 2)) / pictureDurationMs;
  return (
    <canvas
      ref={canvas}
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
 * cannot read a CSS variable by itself): filled from the middle into its own half, and traced as a line in the other
 * half.
 *
 * @param waveformShape How high the waveform stands in each pixel column of the canvas, 0 … 1 (`getWaveformShape`).
 * @param isMoved The dragged waveform is filled downwards, the one that stands still upwards.
 */
function paintWaveformShape(
  element: HTMLCanvasElement,
  context: CanvasRenderingContext2D,
  waveformShape: Float32Array,
  isMoved: boolean,
): void {
  const { width: widthPx, height: heightPx } = element;
  // Canvas pixels per CSS pixel, from the element as it is laid out; 1 where it is not.
  const pixelRatio = element.clientHeight > 0 ? heightPx / element.clientHeight : 1;
  const middlePx = heightPx / 2;
  const fullHeightPx = middlePx - EDGE_MARGIN_CSS_PX * pixelRatio;
  const fillDirection = isMoved ? 1 : -1;
  context.clearRect(0, 0, widthPx, heightPx);
  context.fillStyle = context.strokeStyle = getComputedStyle(element).color;
  context.globalAlpha = FILL_OPACITY;
  waveformShape.forEach((level, column) => {
    if (level > 0) context.fillRect(column, middlePx, 1, fillDirection * level * fullHeightPx);
  });
  context.globalAlpha = 1;
  context.lineWidth = OUTLINE_WIDTH_CSS_PX * pixelRatio;
  context.lineJoin = "round";
  context.beginPath();
  waveformShape.forEach((level, column) => {
    context.lineTo(column + 0.5, middlePx - fillDirection * level * fullHeightPx);
  });
  context.stroke();
}
