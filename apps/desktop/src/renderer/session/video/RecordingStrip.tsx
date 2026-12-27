/**
 * The strip of a recording in the large view of a video (`LargeVideoLightbox`): a piece of the time axis that is
 * exactly this recording.
 */
import type { SourceKind } from "@feldspur/core";
import { formatDuration, SECOND_DURATION_MS, toMilliseconds, toPlainTimeString } from "@feldspur/core/time";
import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useRef, type KeyboardEvent, type PointerEvent, type RefObject } from "react";
import { toCSSVars, usePaintedCanvas } from "../../ui/index.ts";
import { formatPercent } from "../axisRange.ts";
import { getEnvelopeShape } from "../envelope.ts";
import { useLargeVideoPositionSeconds, type LargeVideoPlayback } from "./largeVideoPlayback.ts";
import { getRecordingStripTicks } from "./recordingStripTicks.ts";
import type { StripTranscriptLine } from "./recordingStripTranscriptLines.ts";
import { StripPointedMark, usePointedPoint } from "./StripPointedMark.tsx";
import styles from "./RecordingStrip.module.css";

/** Properties of `RecordingStrip`. */
export interface RecordingStripProps {
  playback: LargeVideoPlayback;
  /** Whether a press, a drag or a key seeks; while not, the strip only shows where the playback stands. */
  canSeek: boolean;
  /** Length of the recording in ms. */
  recordingDurationMs: number;
  /** When the recording starts on the time axis; `null` without a place: the strip then counts the file's own time. */
  startPlainDateTimeMs: number | null;
  /** The recording's kind, whose colour the bar wears. */
  sourceKind: SourceKind;
  /**
   * How loud the recording is over its length (the envelope of the audio analysis, 0 to 250); `null` where the
   * recording has not been analysed: the bar is then plain.
   */
  loudnessValues: Uint8Array | null;
  /**
   * The recording's transcript lines, in the order of their points: a stroke each at the lower edge of the bar, with
   * the legend below, and the start of the line in the mark at the pointer. Empty for a recording without lines.
   */
  transcriptLines: readonly StripTranscriptLine[];
}

/** Width of the bar's drawings in canvas pixels; the style sheet stretches them to the window. */
const DRAWING_WIDTH_PX = 1440;
/** Height of the waveform's drawing in canvas pixels: twice the bar, for screens with two device pixels. */
const WAVEFORM_HEIGHT_PX = 56;
/** The waveform is drawn in at most this many columns. */
const MAX_WAVEFORM_COLUMN_COUNT = 480;
/** The quietest column is still this high, in canvas pixels, so the waveform is one band. */
const MIN_WAVEFORM_COLUMN_HEIGHT_PX = 2;
/** Height of the strokes' drawing and width of one stroke, in canvas pixels. */
const MARKS_HEIGHT_PX = 8;
const MARK_WIDTH_PX = 2;

/** How far ← and → move the playback, in ms; with Shift the larger step. */
const KEY_STEP_DURATION_MS = toMilliseconds({ seconds: 1 });
const LARGE_KEY_STEP_DURATION_MS = toMilliseconds({ seconds: 5 });

/** The keys on the strip and the point each asks for, from the point the playback stands at and the step. */
const SEEK_KEY_TARGETS = {
  ArrowLeft: ({ positionMediaMs }, stepDurationMs) => positionMediaMs - stepDurationMs,
  ArrowDown: ({ positionMediaMs }, stepDurationMs) => positionMediaMs - stepDurationMs,
  ArrowRight: ({ positionMediaMs }, stepDurationMs) => positionMediaMs + stepDurationMs,
  ArrowUp: ({ positionMediaMs }, stepDurationMs) => positionMediaMs + stepDurationMs,
  Home: () => 0,
  End: ({ recordingDurationMs }) => recordingDurationMs,
} as const satisfies Record<
  string,
  (strip: { positionMediaMs: number; recordingDurationMs: number }, stepDurationMs: number) => number
>;

/**
 * The recording as on the time axis: times of day above, the bar in the colour of its kind with its sound drawn in
 * (where the audio analysis has measured it), a stroke per transcript line, and the playhead where the playback stands,
 * with a grip at its top. Nothing fills up as it plays; the playhead alone says where one is (DESIGN.md). A press or a
 * drag in the strip goes to that point. It is a slider: ← and → go a second, with Shift five, Home and End to the
 * ends; its value is read out as time of day and point (“10:41:34 Uhr, Stelle 8:22 von 14:10”). The playhead follows the
 * playback without React drawing anew. While the pointer is over the strip, a mark above it names the point under it
 * (“10:41:34 Uhr · Stelle 4:26”) and, on a stroke, how that transcript line begins (`StripPointedMark`); for the
 * keyboard the mark stands at the playhead while the strip has the focus.
 */
export function RecordingStrip(props: RecordingStripProps) {
  const { t } = useLingui();
  const { playback, canSeek, recordingDurationMs, startPlainDateTimeMs, transcriptLines } = props;
  const strip = useRef<HTMLDivElement>(null);
  const positionSeconds = useLargeVideoPositionSeconds(playback);
  usePlayheadFollowingPlayback(strip, playback, recordingDurationMs);
  const dragHandlers = useSeekByDrag(playback, canSeek, recordingDurationMs);
  const pointing = usePointedPoint(playback, recordingDurationMs);
  const seekOnKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!canSeek) return;
    const targetMediaMs = getKeySeekTargetMediaMs(event, playback.getSnapshot().positionMediaMs, recordingDurationMs);
    if (targetMediaMs === null) return;
    event.preventDefault();
    playback.seek(targetMediaMs);
    pointing.pointAtPlayhead();
  };
  const valueText = useStripValueText(positionSeconds, startPlainDateTimeMs, recordingDurationMs);
  return (
    <div className={styles.recordingStrip} data-kind={props.sourceKind}>
      <div
        ref={strip}
        className={styles.slider}
        role="slider"
        tabIndex={0}
        aria-label={t({
          comment: "Name of the strip below a video shown large, a slider: where the playback stands in the recording",
          message: "Stelle in der Aufnahme",
        })}
        aria-valuemin={0}
        aria-valuemax={Math.floor(recordingDurationMs / SECOND_DURATION_MS)}
        aria-valuenow={positionSeconds}
        aria-valuetext={valueText}
        aria-disabled={!canSeek || undefined}
        {...dragHandlers}
        {...pointing.handlers}
        onPointerMove={(event) => {
          dragHandlers.onPointerMove(event);
          pointing.followPointer(event);
        }}
        onKeyDown={seekOnKeyDown}
      >
        <StripTicks startPlainDateTimeMs={startPlainDateTimeMs} recordingDurationMs={recordingDurationMs} />
        <StripBar {...props} />
        <div className={styles.playhead} aria-hidden="true">
          <i className={styles.grip} />
        </div>
      </div>
      <StripPointedMark
        pointedPoint={pointing.pointedPoint}
        isPointing={pointing.isPointing}
        startPlainDateTimeMs={startPlainDateTimeMs}
        recordingDurationMs={recordingDurationMs}
        transcriptLines={transcriptLines}
      />
      {transcriptLines.length > 0 && <StripLegend />}
    </div>
  );
}

/** The legend below the strip: what the strokes at the lower edge of the bar stand for. */
function StripLegend() {
  return (
    <p className={styles.legend}>
      <Trans comment="Legend below the strip of a video shown large: the small strokes at the lower edge of the bar stand for the lines of the transcript">
        Striche im Balken: Zeilen im Transkript
      </Trans>
    </p>
  );
}

/** The bar of the recording: its sound drawn in, where it was measured, and a stroke per transcript line. */
function StripBar(props: RecordingStripProps) {
  const { recordingDurationMs, transcriptLines } = props;
  return (
    <div className={styles.bar}>
      {props.loudnessValues !== null && <RecordingWaveformDrawing loudnessValues={props.loudnessValues} />}
      {transcriptLines.length > 0 && (
        <TranscriptLineMarksDrawing recordingDurationMs={recordingDurationMs} transcriptLines={transcriptLines} />
      )}
    </div>
  );
}

/** The times of day above the bar (for a recording without a place on the time axis: the points in the file). */
function StripTicks(props: { startPlainDateTimeMs: number | null; recordingDurationMs: number }) {
  const ticks = getRecordingStripTicks(props.startPlainDateTimeMs, props.recordingDurationMs);
  return (
    <ol className={styles.ticks} aria-hidden="true">
      {ticks.map((tick) => (
        <li
          key={tick.recordingFraction}
          className={styles.tick}
          style={toCSSVars({ "tick-fraction": formatPercent(tick.recordingFraction) })}
        >
          {tick.text}
        </li>
      ))}
    </ol>
  );
}

/** The sound of the recording as a band around the middle of the bar, in the bar's kind colour. Only for the eye. */
function RecordingWaveformDrawing({ loudnessValues }: { loudnessValues: Uint8Array }) {
  const envelopeShape = getEnvelopeShape(loudnessValues, MAX_WAVEFORM_COLUMN_COUNT);
  const canvasRef = usePaintedCanvas((canvasElement, renderingContext) =>
    paintWaveform(canvasElement, renderingContext, envelopeShape),
  );
  return (
    <canvas
      ref={canvasRef}
      className={styles.waveform}
      width={DRAWING_WIDTH_PX}
      height={WAVEFORM_HEIGHT_PX}
      aria-hidden="true"
    />
  );
}

/** A stroke per transcript line at the lower edge of the bar, in the ink of the stage. Only for the eye. */
function TranscriptLineMarksDrawing(props: {
  recordingDurationMs: number;
  transcriptLines: readonly StripTranscriptLine[];
}) {
  const { recordingDurationMs, transcriptLines } = props;
  const canvasRef = usePaintedCanvas((canvasElement, renderingContext) =>
    paintTranscriptLineMarks(canvasElement, renderingContext, recordingDurationMs, transcriptLines),
  );
  return (
    <canvas
      ref={canvasRef}
      className={styles.transcriptLineMarks}
      width={DRAWING_WIDTH_PX}
      height={MARKS_HEIGHT_PX}
      aria-hidden="true"
    />
  );
}

/** The pointer's part of the slider: a press goes to the point under it, and so does every move while it is held. */
function useSeekByDrag(playback: LargeVideoPlayback, canSeek: boolean, recordingDurationMs: number) {
  const isDragging = useRef(false);
  const seekToPointer = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width === 0) return;
    const recordingFraction = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    playback.seek(recordingFraction * recordingDurationMs);
  };
  const endDrag = () => {
    isDragging.current = false;
  };
  return {
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
      if (event.button !== 0 || !canSeek) return;
      isDragging.current = true;
      event.currentTarget.setPointerCapture?.(event.pointerId);
      seekToPointer(event);
    },
    onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
      if (isDragging.current) seekToPointer(event);
    },
    onPointerUp: endDrag,
    onPointerCancel: endDrag,
    // The system can take the pointer away without a release (a window that comes to the front).
    onLostPointerCapture: endDrag,
  };
}

/** Keeps the playhead where the playback stands, without React drawing anew. */
function usePlayheadFollowingPlayback(
  strip: RefObject<HTMLDivElement | null>,
  playback: LargeVideoPlayback,
  recordingDurationMs: number,
) {
  // Syncs the playhead with the playback, which lives outside React: its place is written to the strip at every report.
  useEffect(() => {
    const element = strip.current;
    if (!element) return;
    const writePosition = () => {
      const recordingFraction =
        recordingDurationMs > 0 ? playback.getSnapshot().positionMediaMs / recordingDurationMs : 0;
      element.style.setProperty("--position-fraction", formatPercent(Math.min(1, Math.max(0, recordingFraction))));
    };
    writePosition();
    return playback.subscribe(writePosition);
  }, [strip, playback, recordingDurationMs]);
}

/** The slider's value as it is read out: the time of day, where the recording has one, and the point in the file. */
function useStripValueText(
  positionSeconds: number,
  startPlainDateTimeMs: number | null,
  recordingDurationMs: number,
): string {
  const { t } = useLingui();
  const positionText = formatDuration(positionSeconds * SECOND_DURATION_MS);
  const durationText = formatDuration(recordingDurationMs);
  if (startPlainDateTimeMs === null) {
    return t({
      comment:
        "Value of the slider below a video shown large, read out; {positionText}: where the playback stands in the file, like 8:22; {durationText}: length of the recording, like 14:10",
      message: `Stelle ${positionText} von ${durationText}`,
    });
  }
  const plainTimeString = toPlainTimeString(startPlainDateTimeMs + positionSeconds * SECOND_DURATION_MS);
  return t({
    comment:
      "Value of the slider below a video shown large, read out; {plainTimeString}: the time of day at the point, like 10:41:34; {positionText}: where the playback stands in the file, like 8:22; {durationText}: length of the recording, like 14:10",
    message: `${plainTimeString} Uhr, Stelle ${positionText} von ${durationText}`,
  });
}

/** Paints one column per value of the shape, mirrored around the middle, in the canvas's text colour. */
function paintWaveform(
  canvasElement: HTMLCanvasElement,
  renderingContext: CanvasRenderingContext2D,
  envelopeShape: readonly number[],
): void {
  const { width: widthPx, height: heightPx } = canvasElement;
  renderingContext.clearRect(0, 0, widthPx, heightPx);
  if (envelopeShape.length === 0) return;
  renderingContext.fillStyle = getComputedStyle(canvasElement).color;
  const columnWidthPx = widthPx / envelopeShape.length;
  envelopeShape.forEach((loudnessFraction, columnIndex) => {
    const columnHeightPx = Math.max(MIN_WAVEFORM_COLUMN_HEIGHT_PX, loudnessFraction * heightPx);
    // A hair wider than its share, so no gap shows between two columns.
    renderingContext.fillRect(
      columnIndex * columnWidthPx,
      (heightPx - columnHeightPx) / 2,
      columnWidthPx + 1,
      columnHeightPx,
    );
  });
}

/** Paints a stroke at each line's point of the recording, in the canvas's text colour. */
function paintTranscriptLineMarks(
  canvasElement: HTMLCanvasElement,
  renderingContext: CanvasRenderingContext2D,
  recordingDurationMs: number,
  transcriptLines: readonly StripTranscriptLine[],
): void {
  const { width: widthPx, height: heightPx } = canvasElement;
  renderingContext.clearRect(0, 0, widthPx, heightPx);
  if (recordingDurationMs <= 0) return;
  renderingContext.fillStyle = getComputedStyle(canvasElement).color;
  for (const { atMediaMs } of transcriptLines)
    renderingContext.fillRect((atMediaMs / recordingDurationMs) * widthPx, 0, MARK_WIDTH_PX, heightPx);
}

/**
 * Where a key of the slider leads, in ms from the start of the file, within the recording; `null` for a key that is
 * not the slider's.
 */
function getKeySeekTargetMediaMs(
  event: KeyboardEvent,
  positionMediaMs: number,
  recordingDurationMs: number,
): number | null {
  if (event.altKey || event.ctrlKey || event.metaKey || !Object.hasOwn(SEEK_KEY_TARGETS, event.key)) return null;
  const getTargetMediaMs = SEEK_KEY_TARGETS[event.key as keyof typeof SEEK_KEY_TARGETS];
  const targetMediaMs = getTargetMediaMs(
    { positionMediaMs, recordingDurationMs },
    event.shiftKey ? LARGE_KEY_STEP_DURATION_MS : KEY_STEP_DURATION_MS,
  );
  return Math.min(recordingDurationMs, Math.max(0, targetMediaMs));
}
