import { SECOND_DURATION_MS } from "@feldspur/core/time";
import { useEffect, type RefObject } from "react";
import { onPosition, playback, usePlayback } from "../../platform/index.ts";

/** A picture further than this from the playhead is set anew; below it, the eye does not notice. */
const MAX_DRIFT_SECONDS = 0.25;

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
    const targetSeconds = isInside ? (positionPlainDateTimeMs - range.startPlainDateTimeMs) / SECOND_DURATION_MS : 0;
    if (Math.abs(video.currentTime - targetSeconds) > MAX_DRIFT_SECONDS) video.currentTime = targetSeconds;
    if (isInside && isPlaying) {
      // A video that cannot play (missing original, unknown format) simply stays on its frame; the axis says why. One
      // that ended (its file a little shorter than its place on the axis) stays on its last frame: `play()` would start
      // it over from the beginning.
      if (video.paused && !video.ended) video.play().catch(() => {});
    } else if (!video.paused) {
      video.pause();
    }
  };
  follow(playback.get().positionPlainDateTimeMs);
  const stopFollowing = onPosition(follow);
  return () => {
    stopFollowing();
    video.pause();
  };
}
