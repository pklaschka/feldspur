import { usePaintedCanvas } from "../../../../ui/index.ts";
import type { WaveformMarks } from "../../model/index.ts";
import styles from "./WaveformOverview.module.css";

/** Properties of `WaveformOverview`. */
export interface WaveformOverviewProps {
  /** Length of the recording in ms. */
  recordingDurationMs: number;
  /** All lines and notes of the recording. */
  waveformMarks: WaveformMarks;
}

/** Marks the strip with the whole file inside the waveform's slider: a press on it means a point of the whole file. */
export const WAVEFORM_OVERVIEW_ATTRIBUTE = "data-waveform-overview";

/** Width of the strip's picture in canvas pixels: two per CSS pixel of the playback column. */
const OVERVIEW_WIDTH_PX = 720;
/** Height of the strip's picture in canvas pixels; the style sheet stretches it. */
const OVERVIEW_HEIGHT_PX = 8;

/**
 * The slim strip below the waveform that stands for the whole file: filled up to the point of the playback
 * (`--file-progress-fraction`, set by the waveform as the playback moves), with a stroke per line and a band per
 * note. It is part of the waveform's slider, which listens to the presses on it; nothing of its own for the keyboard.
 */
export function WaveformOverview({ recordingDurationMs, waveformMarks }: WaveformOverviewProps) {
  const canvasRef = usePaintedCanvas((canvasElement, renderingContext) =>
    paintOverviewMarks(canvasElement, renderingContext, recordingDurationMs, waveformMarks),
  );
  return (
    <div className={styles.waveformOverview} {...{ [WAVEFORM_OVERVIEW_ATTRIBUTE]: true }}>
      <i className={styles.progress} />
      <canvas
        ref={canvasRef}
        className={styles.marks}
        width={OVERVIEW_WIDTH_PX}
        height={OVERVIEW_HEIGHT_PX}
        aria-hidden="true"
      />
    </div>
  );
}

/** Paints the notes as paler bands and the lines as strokes over the whole file, in the canvas's text color. */
function paintOverviewMarks(
  canvasElement: HTMLCanvasElement,
  renderingContext: CanvasRenderingContext2D,
  recordingDurationMs: number,
  waveformMarks: WaveformMarks,
): void {
  const { width: widthPx, height: heightPx } = canvasElement;
  renderingContext.clearRect(0, 0, widthPx, heightPx);
  if (recordingDurationMs <= 0) return;
  renderingContext.fillStyle = getComputedStyle(canvasElement).color;
  const toColumnPx = (mediaMs: number) => (mediaMs / recordingDurationMs) * widthPx;
  renderingContext.globalAlpha = 0.35;
  for (const noteBand of waveformMarks.noteBands) {
    const bandWidthPx = Math.max(2, toColumnPx(noteBand.toMediaMs) - toColumnPx(noteBand.fromMediaMs));
    renderingContext.fillRect(toColumnPx(noteBand.fromMediaMs), 0, bandWidthPx, heightPx);
  }
  renderingContext.globalAlpha = 1;
  for (const atMediaMs of waveformMarks.transcriptLineAtMediaMsList)
    renderingContext.fillRect(toColumnPx(atMediaMs), 0, 1, heightPx);
}
