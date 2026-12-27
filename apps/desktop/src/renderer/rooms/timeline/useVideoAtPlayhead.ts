import { SECOND_DURATION_MS } from "@feldspur/core/time";
import { useEffect, type RefObject } from "react";
import { onPosition, playback, usePlayback } from "../../platform/index.ts";
import { keepSilentVideoInStep } from "../../session/index.ts";

/** Where a recording lies on the time axis (`PlainDateTimeMs`). */
interface RecordingRange {
  startPlainDateTimeMs: number;
  endPlainDateTimeMs: number;
}

/** What a video can show while the playhead stands past its end, each with whether it stays at its end. */
const FRAMES_PAST_END = {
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
 * @param video The `<video>` to drive; it carries `muted`.
 * @param range Where the recording lies on the axis; `null` for a video without a place, which stays on its first
 *   frame.
 * @param framePastEnd What it shows while the playhead is past its end.
 */
export function useVideoAtPlayhead(
  video: RefObject<HTMLVideoElement | null>,
  range: RecordingRange | null,
  framePastEnd: keyof typeof FRAMES_PAST_END,
): void {
  const isPlaying = usePlayback((state) => state.playing);
  const startPlainDateTimeMs = range?.startPlainDateTimeMs ?? null;
  const endPlainDateTimeMs = range?.endPlainDateTimeMs ?? null;
  // Syncs the video element with the axis's playhead and playback: it follows them while the range is known.
  useEffect(() => {
    const element = video.current;
    if (!element) return;
    const recordingRange =
      startPlainDateTimeMs === null || endPlainDateTimeMs === null
        ? null
        : { startPlainDateTimeMs, endPlainDateTimeMs };
    return followPlayhead(element, recordingRange, isPlaying, FRAMES_PAST_END[framePastEnd]);
  }, [video, isPlaying, framePastEnd, startPlainDateTimeMs, endPlainDateTimeMs]);
}

/**
 * Puts the video at the playhead now and at every move of it, playing while the axis plays inside the recording.
 *
 * @returns What stops following and pauses the video.
 */
function followPlayhead(
  video: HTMLVideoElement,
  range: RecordingRange | null,
  isPlaying: boolean,
  staysAtEnd: boolean,
): () => void {
  const follow = (positionPlainDateTimeMs: number | null) => {
    const isInside =
      positionPlainDateTimeMs !== null &&
      range !== null &&
      positionPlainDateTimeMs >= range.startPlainDateTimeMs &&
      positionPlainDateTimeMs < range.endPlainDateTimeMs;
    const isPastEnd =
      positionPlainDateTimeMs !== null && range !== null && positionPlainDateTimeMs >= range.endPlainDateTimeMs;
    const isAtFirstFrame = !isInside && !(isPastEnd && staysAtEnd);
    const positionMediaSeconds = isAtFirstFrame
      ? 0
      : (Math.min(positionPlainDateTimeMs!, range!.endPlainDateTimeMs) - range!.startPlainDateTimeMs) /
        SECOND_DURATION_MS;
    keepSilentVideoInStep(video, { positionMediaSeconds, isPlaying: isInside && isPlaying });
  };
  follow(playback.get().positionPlainDateTimeMs);
  const stopFollowing = onPosition(follow);
  return () => {
    stopFollowing();
    video.pause();
  };
}
