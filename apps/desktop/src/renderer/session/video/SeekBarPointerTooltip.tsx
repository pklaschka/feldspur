/**
 * The tooltip above the seek bar of a recording (`RecordingSeekBar`) that names the position the pointer is over, and the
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
  type SeekBarTranscriptLine,
} from "./recordingSeekBarTranscriptLines.ts";
import styles from "./SeekBarPointerTooltip.module.css";

/** Properties of `SeekBarPointerTooltip`. */
export type SeekBarPointerTooltipProps = SeekBarPointing & {
  /** When the recording starts on the time axis; `null` without a place: the tooltip then names the position alone. */
  startPlainDateTimeMs: number | null;
  recordingDurationMs: number;
  transcriptLines: readonly SeekBarTranscriptLine[];
};

/** Whether a position of the seek bar is pointed at now, and which one the tooltip names. */
type SeekBarPointing =
  | {
      /** A position is pointed at: the tooltip is shown there. */
      isPointing: true;
      pointedSeekBarPosition: PointedSeekBarPosition;
    }
  | {
      /** Nothing is pointed at: the tooltip goes. */
      isPointing: false;
      /** The position pointed at last, whose words the tooltip keeps while it fades; `null` before the first one. */
      pointedSeekBarPosition: PointedSeekBarPosition | null;
    };

/** The position of the seek bar the pointer or the keyboard is at, which the tooltip above the seek bar names. */
interface PointedSeekBarPosition {
  /** The position, in ms from the start of the file. */
  mediaMs: number;
  /** How far from it the mark of a transcript line may stand to count as pointed at, in ms. */
  transcriptLineMarkReachDurationMs: number;
}

/** Where on the seek bar a pointer event happened. */
interface SeekBarPointerPlace {
  /** The place as a fraction of the recording's length: 0 at its start, 1 at its end. */
  recordingFraction: number;
  /** How wide the seek bar is shown, in CSS pixels. */
  seekBarWidthPx: number;
}

/** How far beside the mark of a transcript line the pointer may be to point at that line, in CSS pixels. */
const TRANSCRIPT_LINE_MARK_REACH_PX = 4;
/**
 * How far from the playhead a transcript line's mark may stand to count as pointed at by the keyboard: half a step of ←
 * and →.
 */
const KEYBOARD_TRANSCRIPT_LINE_MARK_REACH_DURATION_MS = KEY_STEP_DURATION_MS / 2;

/**
 * The tooltip above the seek bar at the position the pointer is over: the time of day there and the position in the file
 * (“10:41:34 Uhr · Stelle 4:26”; without a place on the time axis the position alone), and on the mark of a transcript
 * line below it how the line begins (“IV: Und wie lange …”). It is the app's `Tooltip`, shown at once and moving with
 * the pointer. While it fades out it keeps its place and its words. Only for the eye: the slider's value says the same
 * to a screen reader.
 */
export function SeekBarPointerTooltip(props: SeekBarPointerTooltipProps) {
  const { pointedSeekBarPosition, isPointing, recordingDurationMs } = props;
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
    pointedSeekBarPosition !== null && recordingDurationMs > 0
      ? pointedSeekBarPosition.mediaMs / recordingDurationMs
      : 0;
  return (
    <>
      <i
        ref={anchor}
        className={styles.seekBarPointerTooltip}
        style={toCSSVars({ "pointed-fraction": formatPercent(pointedFraction) })}
        aria-hidden="true"
      />
      <Tooltip ref={tooltip} id={tooltipId} side="above" leavesEscapeToDialog>
        {pointedSeekBarPosition !== null && (
          <PointedSeekBarPositionText
            pointedSeekBarPosition={pointedSeekBarPosition}
            startPlainDateTimeMs={props.startPlainDateTimeMs}
            transcriptLines={props.transcriptLines}
          />
        )}
      </Tooltip>
    </>
  );
}

/**
 * Which position of the seek bar is pointed at: the one under the pointer while it is over the seek bar, and for the
 * keyboard the one the playback stands at while the seek bar has the focus or is moved by its keys.
 *
 * @returns `seekBarPointing` for the `SeekBarPointerTooltip`, `followPointer` for the seek bar's pointer moves,
 *   `pointAtPlayhead` for its keys, and the further handlers to spread on the seek bar.
 */
export function usePointedSeekBarPosition(playback: VideoLightboxPlayback, recordingDurationMs: number) {
  const [pointerSeekBarPosition, setPointerSeekBarPosition] = useState<PointedSeekBarPosition | null>(null);
  const [isPointingAtPlayhead, setIsPointingAtPlayhead] = useState(false);
  const [isPointing, setIsPointing] = useState(false);
  const playheadSeekBarPosition: PointedSeekBarPosition = {
    mediaMs: usePlayheadMediaMs(playback),
    transcriptLineMarkReachDurationMs: KEYBOARD_TRANSCRIPT_LINE_MARK_REACH_DURATION_MS,
  };
  const pointedSeekBarPosition = isPointingAtPlayhead ? playheadSeekBarPosition : pointerSeekBarPosition;
  const seekBarPointing: SeekBarPointing =
    isPointing && pointedSeekBarPosition !== null
      ? { isPointing: true, pointedSeekBarPosition }
      : { isPointing: false, pointedSeekBarPosition };
  const pointAtPlayhead = () => {
    setIsPointingAtPlayhead(true);
    setIsPointing(true);
  };
  const isKeyboardOnSeekBar = (event: FocusEvent<HTMLDivElement> | PointerEvent<HTMLDivElement>) =>
    event.currentTarget.matches(":focus-visible");
  return {
    seekBarPointing,
    pointAtPlayhead,
    followPointer: (event: PointerEvent<HTMLDivElement>) => {
      const seekBarPointerPlace = findSeekBarPointerPlace(event);
      if (seekBarPointerPlace === null) return;
      const { recordingFraction, seekBarWidthPx } = seekBarPointerPlace;
      setIsPointingAtPlayhead(false);
      setIsPointing(true);
      setPointerSeekBarPosition({
        // In whole ms, as every position in a file is counted.
        mediaMs: Math.round(recordingFraction * recordingDurationMs),
        transcriptLineMarkReachDurationMs: (TRANSCRIPT_LINE_MARK_REACH_PX / seekBarWidthPx) * recordingDurationMs,
      });
    },
    /** To spread on the seek bar: where the pointing begins for the keyboard, and where it ends. */
    handlers: {
      // The focus a press with the pointer brings changes nothing: the pointer is over the seek bar and has the tooltip.
      onFocus: (event: FocusEvent<HTMLDivElement>) => {
        if (isKeyboardOnSeekBar(event)) pointAtPlayhead();
      },
      // With the keyboard on the seek bar the tooltip goes back to the playhead, otherwise it goes.
      onPointerLeave: (event: PointerEvent<HTMLDivElement>) => {
        if (isKeyboardOnSeekBar(event)) pointAtPlayhead();
        else setIsPointing(false);
      },
      onBlur: () => setIsPointing(false),
    },
  };
}

/**
 * Where on the seek bar a pointer event happened, kept within the seek bar.
 *
 * @returns `null` while the seek bar has no width.
 */
export function findSeekBarPointerPlace(event: PointerEvent<Element>): SeekBarPointerPlace | null {
  const seekBarBounds = event.currentTarget.getBoundingClientRect();
  if (seekBarBounds.width === 0) return null;
  return {
    recordingFraction: clampToRecording((event.clientX - seekBarBounds.left) / seekBarBounds.width),
    seekBarWidthPx: seekBarBounds.width,
  };
}

/** A fraction of the recording's length, kept within the recording (0 … 1). */
export function clampToRecording(recordingFraction: number): number {
  return Math.min(1, Math.max(0, recordingFraction));
}

/** What the tooltip says: time of day and position, and below them the beginning of the transcript line pointed at. */
function PointedSeekBarPositionText(props: {
  pointedSeekBarPosition: PointedSeekBarPosition;
  startPlainDateTimeMs: number | null;
  transcriptLines: readonly SeekBarTranscriptLine[];
}) {
  const { pointedSeekBarPosition, startPlainDateTimeMs } = props;
  const positionText = formatDuration(pointedSeekBarPosition.mediaMs);
  const plainDateTimeMs = getPlainDateTimeMsAtMediaMs({ startPlainDateTimeMs }, pointedSeekBarPosition.mediaMs);
  const plainTimeString = plainDateTimeMs === null ? null : toPlainTimeString(plainDateTimeMs);
  const transcriptLine = findTranscriptLineNear(
    props.transcriptLines,
    pointedSeekBarPosition.mediaMs,
    pointedSeekBarPosition.transcriptLineMarkReachDurationMs,
  );
  return (
    <>
      {plainTimeString === null ? (
        <Trans comment="Mark above the seek bar of a video in the lightbox, at the pointer, for a recording without a place on the time axis; {positionText}: the point in the file under the pointer, like 4:26">
          Stelle {positionText}
        </Trans>
      ) : (
        <Trans comment="Mark above the seek bar of a video in the lightbox, at the pointer; {plainTimeString}: the time of day at the point under the pointer, like 10:41:34; {positionText}: that point in the file, like 4:26">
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
 * seconds while it plays, so the seek bar is drawn anew once a second and not with every frame.
 */
function usePlayheadMediaMs(playback: VideoLightboxPlayback): number {
  return useSyncExternalStore(playback.subscribe, () => {
    const { positionMediaMs, isPlaying } = playback.getSnapshot();
    return isPlaying ? Math.floor(positionMediaMs / SECOND_DURATION_MS) * SECOND_DURATION_MS : positionMediaMs;
  });
}
