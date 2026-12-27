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
 * the pointer. While it fades out it keeps its place and its words. Only for the eye: the slider's value says the same
 * to a screen reader.
 *
 * @param props.pointedPoint The point it names, or named last; `null` as long as none has been pointed at.
 */
export function StripPointedMark(props: {
  pointedPoint: PointedPoint | null;
  /** Whether the point is pointed at now: the mark is shown, else it goes. */
  isPointing: boolean;
  startPlainDateTimeMs: number | null;
  recordingDurationMs: number;
  transcriptLines: readonly StripTranscriptLine[];
}) {
  const { pointedPoint, isPointing, recordingDurationMs } = props;
  const tooltipId = useId();
  const anchor = useRef<HTMLElement>(null);
  const tooltip = useRef<HTMLSpanElement>(null);
  // Syncs the tooltip, a popover of the browser, with whether a point is pointed at: open at its anchor, or closed.
  useEffect(() => {
    const tooltipElement = tooltip.current;
    if (isPointing && anchor.current) showTooltipAt(tooltipElement, anchor.current);
    else if (tooltipElement?.matches(":popover-open")) tooltipElement.hidePopover();
  }, [isPointing]);
  const pointedFraction =
    pointedPoint !== null && recordingDurationMs > 0 ? pointedPoint.mediaMs / recordingDurationMs : 0;
  return (
    <>
      <i
        ref={anchor}
        className={styles.stripPointedMark}
        style={toCSSVars({ "pointed-fraction": formatPercent(pointedFraction) })}
        aria-hidden="true"
      />
      <Tooltip ref={tooltip} id={tooltipId} side="above" leavesEscapeToDialog>
        {pointedPoint !== null && <PointedPointText {...props} pointedPoint={pointedPoint} />}
      </Tooltip>
    </>
  );
}

/**
 * Which point of the strip is pointed at: the one under the pointer while it is over the strip, and for the keyboard
 * the one the playback stands at while the strip has the focus or is moved by its keys.
 *
 * @returns The point (the last one, once `isPointing` is over), `followPointer` for the strip's pointer moves,
 *   `pointAtPlayhead` for its keys, and the further handlers to spread on the strip.
 */
export function usePointedPoint(playback: LargeVideoPlayback, recordingDurationMs: number) {
  const [pointerPoint, setPointerPoint] = useState<PointedPoint | null>(null);
  const [isPointingAtPlayhead, setIsPointingAtPlayhead] = useState(false);
  const [isPointing, setIsPointing] = useState(false);
  const positionSeconds = useLargeVideoPositionSeconds(playback);
  const playheadPoint: PointedPoint = {
    mediaMs: positionSeconds * SECOND_DURATION_MS,
    strokeReachMs: KEYBOARD_STROKE_REACH_MS,
  };
  const pointAtPlayhead = () => {
    setIsPointingAtPlayhead(true);
    setIsPointing(true);
  };
  // With the keyboard on the strip the mark stands at the playhead, otherwise it goes.
  const pointByFocus = (event: FocusEvent<HTMLDivElement> | PointerEvent<HTMLDivElement>) => {
    if (event.currentTarget.matches(":focus-visible")) pointAtPlayhead();
    else setIsPointing(false);
  };
  return {
    pointedPoint: isPointingAtPlayhead ? playheadPoint : pointerPoint,
    isPointing,
    pointAtPlayhead,
    followPointer: (event: PointerEvent<HTMLDivElement>) => {
      const box = event.currentTarget.getBoundingClientRect();
      if (box.width === 0) return;
      const recordingFraction = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
      setIsPointingAtPlayhead(false);
      setIsPointing(true);
      setPointerPoint({
        // In whole ms, as every point in a file is counted.
        mediaMs: Math.round(recordingFraction * recordingDurationMs),
        strokeReachMs: (STROKE_REACH_PX / box.width) * recordingDurationMs,
      });
    },
    /** To spread on the strip: where the pointing begins for the keyboard, and where it ends. */
    handlers: {
      onFocus: pointByFocus,
      onPointerLeave: pointByFocus,
      onBlur: () => setIsPointing(false),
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
