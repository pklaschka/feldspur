import { SECOND_DURATION_MS } from "@feldspur/core/time";
import { useEffect, type RefObject } from "react";
import { onPosition, playback, usePlayback } from "../../platform/index.ts";
import { keepSilentVideoInStep } from "../../session/index.ts";
import { AXIS_PLAYBACK_RATE } from "./axisSounds.ts";

/** Where a recording lies on the time axis (`PlainDateTimeMs`). */
interface RecordingRange {
  startPlainDateTimeMs: number;
  endPlainDateTimeMs: number;
}

/**
 * Keeps a silent video in step with the playhead of the time axis (concept stage 5, §9): it shows the frame under the
 * playhead and runs along while the axis plays. Its sound comes from the axis (`usePlayer`), so the element is muted.
 * While the playhead stands outside the recording, the video shows its first frame and stands still.
 *
 * @param video The `<video>` to drive; it carries `muted`.
 * @param range Where the recording lies on the axis; `null` for a video without a place, which stays on its first
 *   frame.
 */
export function useVideoAtPlayhead(video: RefObject<HTMLVideoElement | null>, range: RecordingRange | null): void {
  // While the sounds of the axis warm up, the playhead waits, and the picture with it.
  const isPlaying = usePlayback((state) => state.playing && !state.isWarmingUp);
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
    return followPlayhead(element, recordingRange, isPlaying);
  }, [video, isPlaying, startPlainDateTimeMs, endPlainDateTimeMs]);
}

/**
 * Puts the video at the playhead now and at every move of it, playing while the axis plays inside the recording.
 *
 * @returns What stops following and pauses the video.
 */
function followPlayhead(video: HTMLVideoElement, range: RecordingRange | null, isPlaying: boolean): () => void {
  const follow = (positionPlainDateTimeMs: number | null) => {
    const isInside =
      positionPlainDateTimeMs !== null &&
      range !== null &&
      positionPlainDateTimeMs >= range.startPlainDateTimeMs &&
      positionPlainDateTimeMs < range.endPlainDateTimeMs;
    const positionMediaSeconds = isInside
      ? (positionPlainDateTimeMs - range.startPlainDateTimeMs) / SECOND_DURATION_MS
      : 0;
    keepSilentVideoInStep(video, {
      positionMediaSeconds,
      isPlaying: isInside && isPlaying,
      playbackRate: AXIS_PLAYBACK_RATE,
    });
  };
  follow(playback.get().positionPlainDateTimeMs);
  const stopFollowing = onPosition(follow);
  return () => {
    stopFollowing();
    video.pause();
  };
}
