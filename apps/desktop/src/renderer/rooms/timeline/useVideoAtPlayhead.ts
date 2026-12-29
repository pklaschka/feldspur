import { SECOND_DURATION_MS } from "@feldspur/core/time";
import { useEffect, type RefObject } from "react";
import { onPosition, playback, usePlayback } from "../../platform/index.ts";
import { clampToRange, isRecordingCovering, keepSilentVideoInStep, type RecordingRange } from "../../session/index.ts";
import { AXIS_PLAYBACK_RATE } from "./axisSounds.ts";

/**
 * What a video can show while the playhead stands past its end, each with whether that is its last frame.
 */
const FRAMES_SHOWN_PAST_END = {
  /** Its first frame, as while the playhead is before it. */
  firstFrame: false,
  /** Its last frame. */
  lastFrame: true,
} as const satisfies Record<string, boolean>;

/**
 * Keeps a silent video in step with the playhead of the time axis (concept stage 5, §9): it shows the frame under the
 * playhead and runs along while the axis plays. Its sound comes from the axis (`usePlayer`), so the element is muted.
 * While the playhead stands outside the recording, the video shows its first frame and stands still; past the
 * end, its last one if asked for.
 *
 * @param videoRef The `<video>` to drive; it carries `muted`.
 * @param recordingRange Where the recording lies on the axis; `null` for a video without a place, which stays on its
 *   first frame.
 * @param frameShownPastEnd What it shows while the playhead is past its end.
 */
export function useVideoAtPlayhead(
  videoRef: RefObject<HTMLVideoElement | null>,
  recordingRange: RecordingRange | null,
  frameShownPastEnd: keyof typeof FRAMES_SHOWN_PAST_END,
): void {
  // While the sounds of the axis warm up, the playhead waits, and the picture with it.
  const isPlaying = usePlayback((state) => state.playing && !state.isWarmingUp);
  // As two numbers, so the effect starts anew only when the place changes, not with every new object for it.
  const startPlainDateTimeMs = recordingRange?.startPlainDateTimeMs ?? null;
  const endPlainDateTimeMs = recordingRange?.endPlainDateTimeMs ?? null;
  // Syncs the video element with the axis's playhead and playback: it follows them while the range is known.
  useEffect(() => {
    const videoElement = videoRef.current;
    if (!videoElement) return;
    const followedRecordingRange =
      startPlainDateTimeMs === null || endPlainDateTimeMs === null
        ? null
        : { startPlainDateTimeMs, endPlainDateTimeMs };
    return followPlayhead(videoElement, followedRecordingRange, isPlaying, FRAMES_SHOWN_PAST_END[frameShownPastEnd]);
  }, [videoRef, isPlaying, frameShownPastEnd, startPlainDateTimeMs, endPlainDateTimeMs]);
}

/**
 * Puts the video at the playhead now and at every move of it, playing while the axis plays inside the recording.
 *
 * @returns What stops following and pauses the video.
 */
function followPlayhead(
  videoElement: HTMLVideoElement,
  recordingRange: RecordingRange | null,
  isPlaying: boolean,
  showsLastFramePastEnd: boolean,
): () => void {
  const follow = (positionPlainDateTimeMs: number | null) => {
    const isInsideRecording = recordingRange !== null && isRecordingCovering(recordingRange, positionPlainDateTimeMs);
    keepSilentVideoInStep(videoElement, {
      positionMediaSeconds: getShownMediaSeconds(recordingRange, positionPlainDateTimeMs, showsLastFramePastEnd),
      isPlaying: isInsideRecording && isPlaying,
      playbackRate: AXIS_PLAYBACK_RATE,
    });
  };
  follow(playback.get().positionPlainDateTimeMs);
  const stopFollowing = onPosition(follow);
  return () => {
    stopFollowing();
    videoElement.pause();
  };
}

/**
 * The point of the video to show for a playhead, in seconds from the start of the file: the point under the playhead
 * while that is inside the recording, 0 (the first frame) while it is before it or has no position, and past the end
 * the recording's length (the last frame) or 0.
 *
 * @param recordingRange `null` for a video without a place on the axis: always 0.
 */
function getShownMediaSeconds(
  recordingRange: RecordingRange | null,
  positionPlainDateTimeMs: number | null,
  showsLastFramePastEnd: boolean,
): number {
  if (recordingRange === null || positionPlainDateTimeMs === null) return 0;
  const isPastEnd = positionPlainDateTimeMs >= recordingRange.endPlainDateTimeMs;
  if (isPastEnd && !showsLastFramePastEnd) return 0;
  const shownPlainDateTimeMs = clampToRange(recordingRange, positionPlainDateTimeMs);
  return (shownPlainDateTimeMs - recordingRange.startPlainDateTimeMs) / SECOND_DURATION_MS;
}
