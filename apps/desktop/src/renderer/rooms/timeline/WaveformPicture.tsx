import { roundToMultiple } from "@feldspur/core/round";
import type { Peaks, WaveformScale } from "@feldspur/core/waveform";
import { useQueries } from "@tanstack/react-query";
import { useState } from "react";
import { getWaveformPeaksQuery, usePlatform } from "../../platform/index.ts";
import { toCSSVars, usePaintedCanvas } from "../../ui/index.ts";
import type { AnchorPoint } from "./anchorPoints.ts";
import type { DevicePixelSize } from "./devicePixelSize.ts";
import { getWaveformShape, type WaveformShape } from "./waveformShape.ts";
import {
  getReachableMediaRange,
  getTilePeakCount,
  getWaveformTileRanges,
  overlapsMediaRange,
  type MediaRange,
} from "./waveformTiles.ts";
import styles from "./WaveformPicture.module.css";

/** Properties of `WaveformPicture`. */
export interface WaveformPictureProps {
  /** The recording and its point under the middle line while the waveform is not moved. */
  anchorPoint: AnchorPoint;
  /** How far the point under the middle line is moved from there, in ms and fractions of them. */
  pointOffsetMs: number;
  /** How much time the area shows from edge to edge. */
  visibleDurationMs: number;
  scale: WaveformScale;
  /** Whether this is the waveform that is dragged: it is drawn as an outline, the one that stands still as a surface. */
  isMoved: boolean;
  /** The size of the area the picture fills. */
  areaSize: DevicePixelSize;
  /**
   * Nothing new is loaded for now, because the place still changes with every move of the pointer: what is loaded stays
   * in view as far as it reaches.
   */
  isLoadingHeld: boolean;
}

/** What `paintWaveformShape` paints and how. */
interface WaveformPainting {
  waveformShape: WaveformShape;
  /** How far the waveform is moved to the left from where its grid begins at the picture's edge; may be a fraction. */
  movedColumns: number;
  /** The dragged waveform is painted as an outline, the one that stands still as a surface. */
  isMoved: boolean;
  areaSize: DevicePixelSize;
}

/** How opaque the filled waveform is: the line of the moment and the outline of the other one stay readable on it. */
const FILL_OPACITY = 0.55;
/** Width of the outline of the dragged waveform, in CSS pixels. */
const OUTLINE_WIDTH_CSS_PX = 1;
/** The waveform's loudest column ends this far from the edge of the area, in CSS pixels. */
const EDGE_MARGIN_CSS_PX = 4;

/**
 * One of the two waveforms of fine alignment, laid over the other in the same area: the sound of a recording around a
 * point, the point in the middle. Both stand on the same middle line and swing the same way, up and down alike: the
 * one that stands still is a filled surface, the dragged one an outline without a filling. So lying right can be seen,
 * the outline then runs along the edge of the surface, and the two are told apart by their form and not by colour
 * alone.
 *
 * The picture has exactly the device pixels it covers, and each column shows the loudest sample of its own stretch of
 * the file, decoded for just this part (`getWaveformTileRanges`). It is painted anew as the waveform moves, at the
 * fraction of a pixel it moved: a finished picture that is shifted would blur between two pixels. Fills what it lies
 * in, which must be positioned. Not said to screen readers; the captions and the slider's value are.
 */
export function WaveformPicture(props: WaveformPictureProps) {
  const { anchorPoint, pointOffsetMs, visibleDurationMs, scale, isMoved, areaSize, isLoadingHeld } = props;
  const pointMediaMs = anchorPoint.atMediaMs + pointOffsetMs;
  const columnDurationMs = visibleDurationMs / areaSize.widthPx;
  const waveformShape = useWaveformShape(anchorPoint, {
    pointMediaMs,
    centerMediaMs: roundToMultiple(pointMediaMs, visibleDurationMs),
    visibleDurationMs,
    visibleColumnCount: areaSize.widthPx,
    scale,
    isLoadingHeld,
  });
  const canvasRef = usePaintedCanvas((canvasElement, renderingContext) =>
    paintWaveformShape(canvasElement, renderingContext, {
      waveformShape,
      movedColumns: pointOffsetMs / columnDurationMs,
      isMoved,
      areaSize,
    }),
  );
  return (
    <canvas
      ref={canvasRef}
      className={styles.waveformPicture}
      data-moved={isMoved || undefined}
      // Laid out at exactly its own pixels, so that the browser stretches nothing.
      style={toCSSVars({
        "picture-width": `${areaSize.widthPx / areaSize.pixelRatio}px`,
        "picture-height": `${areaSize.heightPx / areaSize.pixelRatio}px`,
      })}
      width={areaSize.widthPx}
      height={areaSize.heightPx}
      aria-hidden="true"
    />
  );
}

/**
 * The shape of the waveform as it is loaded (`getWaveformShape`), reckoned anew only when its tiles, the view or the
 * scale change, not with every move.
 *
 * @param view.pointMediaMs The point under the middle line as the waveform lies now; `anchorPoint` is where it lay
 *   unmoved.
 * @param view.centerMediaMs That point rounded to whole views. Handed in as a number of its own, which most moves leave
 *   the same: only so the React Compiler keeps the shape.
 */
function useWaveformShape(
  anchorPoint: AnchorPoint,
  view: {
    pointMediaMs: number;
    centerMediaMs: number;
    visibleDurationMs: number;
    visibleColumnCount: number;
    scale: WaveformScale;
    isLoadingHeld: boolean;
  },
): WaveformShape {
  const { pointMediaMs, centerMediaMs, visibleDurationMs, visibleColumnCount, scale } = view;
  const tiles = useWaveformTiles(anchorPoint.source, {
    pointMediaMs,
    visibleDurationMs,
    visibleColumnCount,
    isLoadingHeld: view.isLoadingHeld,
  });
  const originMediaMs = anchorPoint.atMediaMs - visibleDurationMs / 2;
  return getWaveformShape(
    tiles,
    { originMediaMs, columnDurationMs: visibleDurationMs / visibleColumnCount },
    getReachableMediaRange(centerMediaMs, visibleDurationMs),
    scale,
  );
}

/**
 * Loads the peaks around a point, fine enough for a column per device pixel.
 *
 * @returns The loaded tiles in the order of the file. While a tile that is in view still loads (another view was
 *   chosen, or the waveform was dragged far), what was shown last, so the waveform does not blink away: peaks say
 *   where they lie, whatever view they were loaded for.
 */
function useWaveformTiles(
  source: AnchorPoint["source"],
  view: { pointMediaMs: number; visibleDurationMs: number; visibleColumnCount: number; isLoadingHeld: boolean },
): Peaks[] {
  const { pointMediaMs, visibleDurationMs, visibleColumnCount, isLoadingHeld } = view;
  const platform = usePlatform();
  const [shownTiles, setShownTiles] = useState<Peaks[]>([]);
  const visibleMediaRange: MediaRange = {
    fromMediaMs: pointMediaMs - visibleDurationMs / 2,
    toMediaMs: pointMediaMs + visibleDurationMs / 2,
  };
  const tileRanges = getWaveformTileRanges(pointMediaMs, visibleDurationMs, source.durationMs);
  const getTileQuery = (tileRange: MediaRange) =>
    getWaveformPeaksQuery(platform, source.id, { ...tileRange, bucketCount: getTilePeakCount(visibleColumnCount) });
  const isViewLoaded = useQueries({
    queries: tileRanges
      .filter((tileRange) => overlapsMediaRange(tileRange, visibleMediaRange))
      .map((tileRange) => ({
        ...getTileQuery(tileRange),
        // What is loaded already still counts.
        enabled: !isLoadingHeld,
      })),
    combine: (tileQueries) => tileQueries.every((tileQuery) => !tileQuery.isPending),
  });
  const loadedTiles = useQueries({
    // What is out of sight waits for what is in view: every tile is a run of ffmpeg, and both waveforms load at once.
    queries: tileRanges.map((tileRange) => ({
      ...getTileQuery(tileRange),
      enabled: !isLoadingHeld && (isViewLoaded || overlapsMediaRange(tileRange, visibleMediaRange)),
    })),
    // React Query keeps the result the same as long as the tiles in it are.
    combine: (tileQueries) => tileQueries.flatMap((tileQuery) => tileQuery.data ?? []),
  });
  if (isViewLoaded && loadedTiles !== shownTiles) setShownTiles(loadedTiles);
  return isViewLoaded ? loadedTiles : shownTiles;
}

/**
 * Paints a waveform onto its canvas, in the colour the style sheet gives the canvas as its text colour (a canvas
 * cannot read a CSS variable by itself), mirrored at the middle: as a surface, or as an outline.
 */
function paintWaveformShape(
  canvasElement: HTMLCanvasElement,
  renderingContext: CanvasRenderingContext2D,
  { waveformShape, movedColumns, isMoved, areaSize }: WaveformPainting,
): void {
  const { widthPx, heightPx, pixelRatio } = areaSize;
  const middlePx = heightPx / 2;
  const fullHeightPx = middlePx - EDGE_MARGIN_CSS_PX * pixelRatio;
  const shapeStartPx = waveformShape.firstColumn - movedColumns;
  // Only what is in view, and a column beyond each edge, so the outline runs out of the picture.
  const firstIndex = Math.max(0, Math.floor(-shapeStartPx) - 1);
  const visibleLevels = waveformShape.columnLevels.subarray(firstIndex, Math.ceil(widthPx - shapeStartPx) + 1);
  const firstColumnPx = shapeStartPx + firstIndex;
  renderingContext.clearRect(0, 0, widthPx, heightPx);
  renderingContext.fillStyle = renderingContext.strokeStyle = getComputedStyle(canvasElement).color;
  if (!isMoved) {
    renderingContext.globalAlpha = FILL_OPACITY;
    visibleLevels.forEach((level, index) => {
      const levelPx = level * fullHeightPx;
      if (level > 0) renderingContext.fillRect(firstColumnPx + index, middlePx - levelPx, 1, 2 * levelPx);
    });
    return;
  }
  renderingContext.globalAlpha = 1;
  renderingContext.lineWidth = OUTLINE_WIDTH_CSS_PX * pixelRatio;
  renderingContext.lineJoin = "bevel";
  for (const swingDirection of [-1, 1]) {
    renderingContext.beginPath();
    visibleLevels.forEach((level, index) => {
      renderingContext.lineTo(firstColumnPx + index + 0.5, middlePx + swingDirection * level * fullHeightPx);
    });
    renderingContext.stroke();
  }
}
