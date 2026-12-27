/**
 * The mark above the strip of a recording (`RecordingStrip`) that names the point the pointer is over, and the hook
 * that knows which point that is.
 */
import { formatDuration, SECOND_DURATION_MS, toMilliseconds, toPlainTimeString } from "@feldspur/core/time";
import { Trans } from "@lingui/react/macro";
import { useEffect, useId, useRef, useState, type FocusEvent, type PointerEvent } from "react";
import { showTooltipAt, toCSSVars, Tooltip } from "../../ui/index.ts";
import { formatPercent } from "../axisRange.ts";
import { useLargeVideoPositionSeconds, type LargeVideoPlayback } from "./largeVideoPlayback.ts";
import {
  findTranscriptLineNear,
  toTranscriptLineStart,
  type StripTranscriptLine,
} from "./recordingStripTranscriptLines.ts";
import styles from "./StripPointedMark.module.css";

/** The point of the strip the pointer or the keyboard is at, which the mark above the strip names. */
interface PointedPoint {
  /** The point, in ms from the start of the file. */
  mediaMs: number;
  /** How far from it the stroke of a transcript line may stand to count as pointed at, in ms. */
  strokeReachMs: number;
}

/** How far beside a stroke the pointer may be to point at its transcript line, in CSS pixels. */
const STROKE_REACH_PX = 4;
/** How far from the playhead a stroke may stand to count as pointed at by the keyboard, in ms: half a step of ← and →. */
const KEYBOARD_STROKE_REACH_MS = toMilliseconds({ seconds: 1 }) / 2;

/**
 * The mark above the strip at the point the pointer is over: the time of day there and the point in the file
 * (“10:41:34 Uhr · Stelle 4:26”; without a place on the time axis the point alone), and on the stroke of a transcript
 * line below it how the line begins (“IV: Und wie lange …”). It is the app's `Tooltip`, shown at once and moving with
 * the pointer. Only for the eye: the slider's value says the same to a screen reader.
 */
export function StripPointedMark(props: {
  pointedPoint: PointedPoint | null;
  startPlainDateTimeMs: number | null;
  recordingDurationMs: number;
  transcriptLines: readonly StripTranscriptLine[];
}) {
  const { pointedPoint, recordingDurationMs } = props;
  const tooltipId = useId();
  const anchor = useRef<HTMLElement>(null);
  const tooltip = useRef<HTMLSpanElement>(null);
  const isPointing = pointedPoint !== null;
  // Syncs the tooltip, a popover of the browser, with whether a point is pointed at: open at its anchor, or closed.
  useEffect(() => {
    const tooltipElement = tooltip.current;
    if (isPointing && anchor.current) showTooltipAt(tooltipElement, anchor.current);
    else if (tooltipElement?.matches(":popover-open")) tooltipElement.hidePopover();
  }, [isPointing]);
  const pointedFraction = isPointing && recordingDurationMs > 0 ? pointedPoint.mediaMs / recordingDurationMs : 0;
  return (
    <>
      <i
        ref={anchor}
        className={styles.stripPointedMark}
        style={toCSSVars({ "pointed-fraction": formatPercent(pointedFraction) })}
        aria-hidden="true"
      />
      <Tooltip ref={tooltip} id={tooltipId} side="above">
        {isPointing && <PointedPointText {...props} pointedPoint={pointedPoint} />}
      </Tooltip>
    </>
  );
}

/**
 * Which point of the strip is pointed at: the one under the pointer while it is over the strip, and for the keyboard
 * the one the playback stands at while the strip has the focus.
 *
 * @returns The point, `followPointer` for the strip's pointer moves, and the further handlers to spread on the strip.
 */
export function usePointedPoint(playback: LargeVideoPlayback, recordingDurationMs: number) {
  const [pointerPoint, setPointerPoint] = useState<PointedPoint | null>(null);
  const [isFocusedByKeyboard, setIsFocusedByKeyboard] = useState(false);
  const positionSeconds = useLargeVideoPositionSeconds(playback);
  const playheadPoint: PointedPoint = {
    mediaMs: positionSeconds * SECOND_DURATION_MS,
    strokeReachMs: KEYBOARD_STROKE_REACH_MS,
  };
  const endPointing = () => {
    setPointerPoint(null);
    setIsFocusedByKeyboard(false);
  };
  return {
    pointedPoint: pointerPoint ?? (isFocusedByKeyboard ? playheadPoint : null),
    followPointer: (event: PointerEvent<HTMLDivElement>) => {
      const box = event.currentTarget.getBoundingClientRect();
      if (box.width === 0) return;
      const recordingFraction = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
      setPointerPoint({
        // In whole ms, as every point in a file is counted.
        mediaMs: Math.round(recordingFraction * recordingDurationMs),
        strokeReachMs: (STROKE_REACH_PX / box.width) * recordingDurationMs,
      });
    },
    /** To spread on the strip: where the pointing begins for the keyboard, and where it ends. */
    handlers: {
      onFocus: (event: FocusEvent<HTMLDivElement>) =>
        setIsFocusedByKeyboard(event.currentTarget.matches(":focus-visible")),
      onPointerLeave: endPointing,
      onBlur: endPointing,
    },
  };
}

/** What the mark says: time of day and point, and below them the start of the transcript line pointed at. */
function PointedPointText(props: {
  pointedPoint: PointedPoint;
  startPlainDateTimeMs: number | null;
  transcriptLines: readonly StripTranscriptLine[];
}) {
  const { pointedPoint, startPlainDateTimeMs } = props;
  const positionText = formatDuration(pointedPoint.mediaMs);
  const plainTimeString =
    startPlainDateTimeMs === null ? null : toPlainTimeString(startPlainDateTimeMs + pointedPoint.mediaMs);
  const transcriptLine = findTranscriptLineNear(
    props.transcriptLines,
    pointedPoint.mediaMs,
    pointedPoint.strokeReachMs,
  );
  return (
    <>
      {plainTimeString === null ? (
        <Trans comment="Mark above the strip of a video shown large, at the pointer, for a recording without a place on the time axis; {positionText}: the point in the file under the pointer, like 4:26">
          Stelle {positionText}
        </Trans>
      ) : (
        <Trans comment="Mark above the strip of a video shown large, at the pointer; {plainTimeString}: the time of day at the point under the pointer, like 10:41:34; {positionText}: that point in the file, like 4:26">
          {plainTimeString} Uhr · Stelle {positionText}
        </Trans>
      )}
      {transcriptLine && `\n${toTranscriptLineStart(transcriptLine)}`}
    </>
  );
}
