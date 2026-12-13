import { useEffect, useEffectEvent } from "react";
import { playback, useMediaAddress, usePlayback } from "../../platform/index.ts";
import type { AxisRange } from "./axis.ts";
import { stopSounds, syncSounds, type PlayableRecording, type Sound } from "./sounds.ts";

/**
 * Plays the time axis while the shared playback runs: moves the playhead with the clock from where it stands (from
 * the start of the content when it stands outside), lets every recording under it sound, and stops at the end of
 * the content. A seek while playing (a click on the axis, a typed time) is taken up at the next frame. Leaving the
 * room stops the playback.
 *
 * @param contentRange From when to when the session's content reaches.
 * @param isResting Something else plays through the shared playback right now (the two recordings of a suggestion,
 *   `usePairPlayer`): the axis stays silent and leaves the playhead alone.
 */
export function usePlayer(recordings: readonly PlayableRecording[], contentRange: AxisRange, isResting: boolean): void {
  const getMediaAddress = useMediaAddress();
  const isPlaying = usePlayback((state) => state.playing);
  // Recordings and content are read anew at every frame, not handed to the effect: a new view of the session while
  // playing (fetched again, a clock synced) must not start every sound anew.
  const getLatestContentRange = useEffectEvent(() => contentRange);
  const syncSoundsAt = useEffectEvent((sounds: Map<string, Sound>, positionPlainDateTimeMs: number) =>
    syncSounds(sounds, recordings, positionPlainDateTimeMs, (sourceId) => new Audio(getMediaAddress(sourceId))),
  );
  useEffect(() => {
    if (!isPlaying || isResting) return;
    const sounds = new Map<string, Sound>();
    const { startPlainDateTimeMs, endPlainDateTimeMs } = getLatestContentRange();
    const startPosition = playback.get().positionPlainDateTimeMs;
    const isInsideContent =
      startPosition !== null && startPosition >= startPlainDateTimeMs && startPosition < endPlainDateTimeMs;
    let positionPlainDateTimeMs = isInsideContent ? startPosition : startPlainDateTimeMs;
    let lastFrameMs = performance.now();
    let frame = 0;
    const advance = (nowMs: number) => {
      const storedPosition = playback.get().positionPlainDateTimeMs;
      // Someone else moved the playhead since the last frame: go on from there.
      const wasSought = storedPosition !== null && storedPosition !== positionPlainDateTimeMs;
      // The first frame may carry a time from before the effect started; the playhead never runs backwards.
      const elapsedDurationMs = Math.max(0, nowMs - lastFrameMs);
      positionPlainDateTimeMs = wasSought ? storedPosition : positionPlainDateTimeMs + elapsedDurationMs;
      lastFrameMs = nowMs;
      const contentEndPlainDateTimeMs = getLatestContentRange().endPlainDateTimeMs;
      if (positionPlainDateTimeMs >= contentEndPlainDateTimeMs) {
        playback.tick(contentEndPlainDateTimeMs);
        playback.pause();
        return;
      }
      playback.tick(positionPlainDateTimeMs);
      syncSoundsAt(sounds, positionPlainDateTimeMs);
      frame = requestAnimationFrame(advance);
    };
    playback.tick(positionPlainDateTimeMs);
    frame = requestAnimationFrame(advance);
    return () => {
      cancelAnimationFrame(frame);
      stopSounds(sounds);
    };
  }, [isPlaying, isResting]);
  // The playback belongs to the session, not to the room: without the room nothing would move the playhead.
  useEffect(() => () => playback.pause(), []);
}
