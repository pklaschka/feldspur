import { getPeakLevel, type Peaks } from "@feldspur/core/waveform";
import { useEffect, useRef } from "react";
import { toCSSVars } from "../../../ui/index.ts";
import styles from "./WaveformTilePicture.module.css";

/** Into how many columns the peaks of one tile are divided: two per CSS pixel of the playback column. */
export const WAVEFORM_TILE_COLUMN_COUNT = 720;
/** Height of a tile's picture in canvas pixels; the style sheet stretches it to the waveform's height. */
const WAVEFORM_TILE_HEIGHT_PX = 148;
/** Matches when the window is dark; the colour of the waveform differs between light and dark. */
const DARK_SCHEME_QUERY = "(prefers-color-scheme: dark)";

/** Properties of `WaveformTilePicture`. */
export interface WaveformTilePictureProps {
  /** Which tile this is, counted from 0 at the start of the file; it lies that many spans from the start. */
  tileIndex: number;
  /** The tile's peaks; `null` while they load or could not be had, and then nothing is drawn. */
  peaks: Peaks | null;
}

/**
 * One tile of the waveform in the room “Transkription”: the sound of one span of the recording as a picture, mirrored
 * around the middle line, heights in dB so quiet speech stays visible. It lies in the waveform's film at its place
 * (`--tile-index` spans from the start) and is painted once per peaks, not as the playback moves. Not said to screen
 * readers; the slider around it is.
 */
export function WaveformTilePicture({ tileIndex, peaks }: WaveformTilePictureProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  // Paints the peaks onto the canvas, and paints them again when the window turns dark or light: the canvas takes
  // its colour from the style sheet once, at painting.
  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    const paint = () => paintPeaks(element, context, peaks);
    paint();
    const listening = new AbortController();
    matchMedia(DARK_SCHEME_QUERY).addEventListener("change", paint, { signal: listening.signal });
    return () => listening.abort();
  }, [peaks]);
  return (
    <canvas
      ref={canvas}
      className={styles.waveformTilePicture}
      style={toCSSVars({ "tile-index": String(tileIndex) })}
      width={WAVEFORM_TILE_COLUMN_COUNT}
      height={WAVEFORM_TILE_HEIGHT_PX}
      aria-hidden="true"
    />
  );
}

/** Paints one column per bin, as high as its loudest sample, in the canvas's text colour. */
function paintPeaks(element: HTMLCanvasElement, context: CanvasRenderingContext2D, peaks: Peaks | null): void {
  const { width: widthPx, height: heightPx } = element;
  context.clearRect(0, 0, widthPx, heightPx);
  if (!peaks) return;
  context.fillStyle = getComputedStyle(element).color;
  const middlePx = heightPx / 2;
  const columnWidthPx = widthPx / peaks.max.length;
  peaks.max.forEach((largestSample, bucketIndex) => {
    const loudestSample = Math.max(Math.abs(largestSample), Math.abs(peaks.min[bucketIndex] ?? 0));
    const levelPx = getPeakLevel(loudestSample, "log") * middlePx;
    if (levelPx > 0) context.fillRect(bucketIndex * columnWidthPx, middlePx - levelPx, columnWidthPx, 2 * levelPx);
  });
}
