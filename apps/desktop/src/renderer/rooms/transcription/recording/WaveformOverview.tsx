import { useEffect, useRef } from "react";
import type { WaveformMarks } from "./waveformMarks.ts";
import styles from "./WaveformOverview.module.css";

/** Marks the strip with the whole file inside the waveform's slider: a press on it means a point of the whole file. */
export const WAVEFORM_OVERVIEW_ATTRIBUTE = "data-waveform-overview";

/** Width of the strip's picture in canvas pixels: two per CSS pixel of the playback column. */
const OVERVIEW_WIDTH_PX = 720;
/** Height of the strip's picture in canvas pixels; the style sheet stretches it. */
const OVERVIEW_HEIGHT_PX = 8;
/** Matches when the window is dark; the colours of the marks differ between light and dark. */
const DARK_SCHEME_QUERY = "(prefers-color-scheme: dark)";

/** Properties of `WaveformOverview`. */
export interface WaveformOverviewProps {
  /** Length of the recording in ms. */
  durationMs: number;
  /** All lines and notes of the recording. */
  waveformMarks: WaveformMarks;
}

/**
 * The slim strip below the waveform that stands for the whole file: filled up to the point of the playback
 * (`--file-progress-fraction`, set by the waveform as the playback moves), with a stroke per line and a band per
 * note. It is part of the waveform's slider, which hears the presses on it; nothing of its own for the keyboard.
 */
export function WaveformOverview({ durationMs, waveformMarks }: WaveformOverviewProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  // Paints the marks onto the canvas, and again when the window turns dark or light: the canvas takes its colour
  // from the style sheet once, at painting.
  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    const paint = () => paintOverviewMarks(element, context, durationMs, waveformMarks);
    paint();
    const listening = new AbortController();
    matchMedia(DARK_SCHEME_QUERY).addEventListener("change", paint, { signal: listening.signal });
    return () => listening.abort();
  }, [durationMs, waveformMarks]);
  return (
    <div className={styles.waveformOverview} {...{ [WAVEFORM_OVERVIEW_ATTRIBUTE]: true }}>
      <i className={styles.progress} />
      <canvas
        ref={canvas}
        className={styles.marks}
        width={OVERVIEW_WIDTH_PX}
        height={OVERVIEW_HEIGHT_PX}
        aria-hidden="true"
      />
    </div>
  );
}

/** Paints the notes as paler bands and the lines as strokes over the whole file, in the canvas's text colour. */
function paintOverviewMarks(
  element: HTMLCanvasElement,
  context: CanvasRenderingContext2D,
  durationMs: number,
  waveformMarks: WaveformMarks,
): void {
  const { width: widthPx, height: heightPx } = element;
  context.clearRect(0, 0, widthPx, heightPx);
  if (durationMs <= 0) return;
  context.fillStyle = getComputedStyle(element).color;
  const toColumnPx = (mediaMs: number) => (mediaMs / durationMs) * widthPx;
  context.globalAlpha = 0.35;
  for (const noteBand of waveformMarks.noteBands) {
    const bandWidthPx = Math.max(2, toColumnPx(noteBand.toMediaMs) - toColumnPx(noteBand.fromMediaMs));
    context.fillRect(toColumnPx(noteBand.fromMediaMs), 0, bandWidthPx, heightPx);
  }
  context.globalAlpha = 1;
  for (const atMediaMs of waveformMarks.transcriptLineAtMediaMsList)
    context.fillRect(toColumnPx(atMediaMs), 0, 1, heightPx);
}
