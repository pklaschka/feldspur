/**
 * The tooltip above the strip of a recording (`RecordingStrip`) that names the position the pointer is over, and the
 * hook that knows which position that is.
 */
import { formatDuration, SECOND_DURATION_MS, toPlainTimeString } from "@feldspur/core/time";
import { Trans } from "@lingui/react/macro";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type FocusEvent, type PointerEvent } from "react";
import { showTooltipAt, toCSSVars, Tooltip } from "../../ui/index.ts";
import { formatPercent } from "../axisRange.ts";
import { getPlainDateTimeMsAtMediaMs } from "../placement.ts";
import type { VideoLightboxPlayback } from "./videoLightboxPlayback.ts";
import { KEY_STEP_DURATION_MS } from "./recordingSeekKeys.ts";
import {
  findTranscriptLineNear,
  formatTranscriptLineBeginning,
  type StripTranscriptLine,
} from "./recordingStripTranscriptLines.ts";
import styles from "./StripPointerTooltip.module.css";

/** Properties of `StripPointerTooltip`. */
export type StripPointerTooltipProps = StripPointing & {
  /** When the recording starts on the time axis; `null` without a place: the tooltip then names the position alone. */
  startPlainDateTimeMs: number | null;
  recordingDurationMs: number;
  transcriptLines: readonly StripTranscriptLine[];
};

/** Whether a position of the strip is pointed at now, and which one the tooltip names. */
type StripPointing =
  | {
      /** A position is pointed at: the tooltip is shown there. */
      isPointing: true;
      pointedStripPosition: PointedStripPosition;
    }
  | {
      /** Nothing is pointed at: the tooltip goes. */
      isPointing: false;
      /** The position pointed at last, whose words the tooltip keeps while it fades; `null` before the first one. */
      pointedStripPosition: PointedStripPosition | null;
    };

/** The position of the strip the pointer or the keyboard is at, which the tooltip above the strip names. */
interface PointedStripPosition {
  /** The position, in ms from the start of the file. */
  mediaMs: number;
  /** How far from it the mark of a transcript line may stand to count as pointed at, in ms. */
  transcriptLineMarkReachDurationMs: number;
}

/** Where on the strip a pointer event happened. */
interface StripPointerPlace {
  /** The place as a fraction of the recording's length: 0 at its start, 1 at its end. */
  recordingFraction: number;
  /** How wide the strip is shown, in CSS pixels. */
  stripWidthPx: number;
}

/** How far beside the mark of a transcript line the pointer may be to point at that line, in CSS pixels. */
const TRANSCRIPT_LINE_MARK_REACH_PX = 4;
/**
 * How far from the playhead a transcript line's mark may stand to count as pointed at by the keyboard: half a step of ←
 * and →.
 */
const KEYBOARD_TRANSCRIPT_LINE_MARK_REACH_DURATION_MS = KEY_STEP_DURATION_MS / 2;

/**
 * The tooltip above the strip at the position the pointer is over: the time of day there and the position in the file
 * (“10:41:34 Uhr · Stelle 4:26”; without a place on the time axis the position alone), and on the mark of a transcript
 * line below it how the line begins (“IV: Und wie lange …”). It is the app's `Tooltip`, shown at once and moving with
 * the pointer. While it fades out it keeps its place and its words. Only for the eye: the slider's value says the same
 * to a screen reader.
 */
export function StripPointerTooltip(props: StripPointerTooltipProps) {
  const { pointedStripPosition, isPointing, recordingDurationMs } = props;
  const tooltipId = useId();
  const anchor = useRef<HTMLElement>(null);
  const tooltip = useRef<HTMLSpanElement>(null);
  // Syncs the tooltip, a popover of the browser, with whether a position is pointed at: open at its anchor, or closed.
  useEffect(() => {
    const tooltipElement = tooltip.current;
    if (isPointing && anchor.current) showTooltipAt(tooltipElement, anchor.current);
    else if (tooltipElement?.matches(":popover-open")) tooltipElement.hidePopover();
  }, [isPointing]);
  const pointedFraction =
    pointedStripPosition !== null && recordingDurationMs > 0 ? pointedStripPosition.mediaMs / recordingDurationMs : 0;
  return (
    <>
      <i
        ref={anchor}
        className={styles.stripPointerTooltip}
        style={toCSSVars({ "pointed-fraction": formatPercent(pointedFraction) })}
        aria-hidden="true"
      />
      <Tooltip ref={tooltip} id={tooltipId} side="above" leavesEscapeToDialog>
        {pointedStripPosition !== null && (
          <PointedStripPositionText
            pointedStripPosition={pointedStripPosition}
            startPlainDateTimeMs={props.startPlainDateTimeMs}
            transcriptLines={props.transcriptLines}
          />
        )}
      </Tooltip>
    </>
  );
}

/**
 * Which position of the strip is pointed at: the one under the pointer while it is over the strip, and for the
 * keyboard the one the playback stands at while the strip has the focus or is moved by its keys.
 *
 * @returns `stripPointing` for the `StripPointerTooltip`, `followPointer` for the strip's pointer moves,
 *   `pointAtPlayhead` for its keys, and the further handlers to spread on the strip.
 */
export function usePointedStripPosition(playback: VideoLightboxPlayback, recordingDurationMs: number) {
  const [pointerStripPosition, setPointerStripPosition] = useState<PointedStripPosition | null>(null);
  const [isPointingAtPlayhead, setIsPointingAtPlayhead] = useState(false);
  const [isPointing, setIsPointing] = useState(false);
  const playheadStripPosition: PointedStripPosition = {
    mediaMs: usePlayheadMediaMs(playback),
    transcriptLineMarkReachDurationMs: KEYBOARD_TRANSCRIPT_LINE_MARK_REACH_DURATION_MS,
  };
  const pointedStripPosition = isPointingAtPlayhead ? playheadStripPosition : pointerStripPosition;
  const stripPointing: StripPointing =
    isPointing && pointedStripPosition !== null
      ? { isPointing: true, pointedStripPosition }
      : { isPointing: false, pointedStripPosition };
  const pointAtPlayhead = () => {
    setIsPointingAtPlayhead(true);
    setIsPointing(true);
  };
  const isKeyboardOnStrip = (event: FocusEvent<HTMLDivElement> | PointerEvent<HTMLDivElement>) =>
    event.currentTarget.matches(":focus-visible");
  return {
    stripPointing,
    pointAtPlayhead,
    followPointer: (event: PointerEvent<HTMLDivElement>) => {
      const stripPointerPlace = findStripPointerPlace(event);
      if (stripPointerPlace === null) return;
      const { recordingFraction, stripWidthPx } = stripPointerPlace;
      setIsPointingAtPlayhead(false);
      setIsPointing(true);
      setPointerStripPosition({
        // In whole ms, as every position in a file is counted.
        mediaMs: Math.round(recordingFraction * recordingDurationMs),
        transcriptLineMarkReachDurationMs: (TRANSCRIPT_LINE_MARK_REACH_PX / stripWidthPx) * recordingDurationMs,
      });
    },
    /** To spread on the strip: where the pointing begins for the keyboard, and where it ends. */
    handlers: {
      // The focus a press with the pointer brings changes nothing: the pointer is over the strip and has the tooltip.
      onFocus: (event: FocusEvent<HTMLDivElement>) => {
        if (isKeyboardOnStrip(event)) pointAtPlayhead();
      },
      // With the keyboard on the strip the tooltip goes back to the playhead, otherwise it goes.
      onPointerLeave: (event: PointerEvent<HTMLDivElement>) => {
        if (isKeyboardOnStrip(event)) pointAtPlayhead();
        else setIsPointing(false);
      },
      onBlur: () => setIsPointing(false),
    },
  };
}

/**
 * Where on the strip a pointer event happened, kept within the strip.
 *
 * @returns `null` while the strip has no width.
 */
export function findStripPointerPlace(event: PointerEvent<Element>): StripPointerPlace | null {
  const stripBounds = event.currentTarget.getBoundingClientRect();
  if (stripBounds.width === 0) return null;
  return {
    recordingFraction: clampToRecording((event.clientX - stripBounds.left) / stripBounds.width),
    stripWidthPx: stripBounds.width,
  };
}

/** A fraction of the recording's length, kept within the recording (0 … 1). */
export function clampToRecording(recordingFraction: number): number {
  return Math.min(1, Math.max(0, recordingFraction));
}

/** What the tooltip says: time of day and position, and below them the beginning of the transcript line pointed at. */
function PointedStripPositionText(props: {
  pointedStripPosition: PointedStripPosition;
  startPlainDateTimeMs: number | null;
  transcriptLines: readonly StripTranscriptLine[];
}) {
  const { pointedStripPosition, startPlainDateTimeMs } = props;
  const positionText = formatDuration(pointedStripPosition.mediaMs);
  const plainDateTimeMs = getPlainDateTimeMsAtMediaMs({ startPlainDateTimeMs }, pointedStripPosition.mediaMs);
  const plainTimeString = plainDateTimeMs === null ? null : toPlainTimeString(plainDateTimeMs);
  const transcriptLine = findTranscriptLineNear(
    props.transcriptLines,
    pointedStripPosition.mediaMs,
    pointedStripPosition.transcriptLineMarkReachDurationMs,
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
      {transcriptLine && `\n${formatTranscriptLineBeginning(transcriptLine)}`}
    </>
  );
}

/**
 * Where the playhead stands, in ms from the start of the file, for the tooltip of the keyboard: exactly while the
 * playback is paused, so the tooltip stands on the playhead and finds the transcript line marked there; in whole
 * seconds while it plays, so the strip is drawn anew once a second and not with every frame.
 */
function usePlayheadMediaMs(playback: VideoLightboxPlayback): number {
  return useSyncExternalStore(playback.subscribe, () => {
    const { positionMediaMs, isPlaying } = playback.getSnapshot();
    return isPlaying ? Math.floor(positionMediaMs / SECOND_DURATION_MS) * SECOND_DURATION_MS : positionMediaMs;
  });
}
