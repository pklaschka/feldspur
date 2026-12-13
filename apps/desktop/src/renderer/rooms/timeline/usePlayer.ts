import { useEffect } from "react";
import { playback, useMediaAddress, usePlayback } from "../../platform/index.ts";
import type { AxisRange } from "./axis.ts";
import { stopSounds, syncSounds, type PlayableRecording, type Sound } from "./sounds.ts";

/**
 * Plays the time axis while the shared playback runs: moves the playhead with the clock from where it stands (from
 * the start of the content when it stands nowhere), lets every recording under it sound, and stops at the end of
 * the content. A seek while playing (a click on the axis, a typed time) is taken up at the next frame. Leaving the
 * room stops the playback.
 *
 * @param contentSpan From when to when the session's content reaches.
 */
export function usePlayer(recordings: readonly PlayableRecording[], contentSpan: AxisRange): void {
  const getMediaAddress = useMediaAddress();
  const isPlaying = usePlayback((state) => state.playing);
  const { startPlainDateTimeMs, endPlainDateTimeMs } = contentSpan;
  useEffect(() => {
    if (!isPlaying) return;
    const sounds = new Map<string, Sound>();
    const createSound = (sourceId: string) => new Audio(getMediaAddress(sourceId));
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
      positionPlainDateTimeMs = wasSought ? storedPosition : positionPlainDateTimeMs + (nowMs - lastFrameMs);
      lastFrameMs = nowMs;
      if (positionPlainDateTimeMs >= endPlainDateTimeMs) {
        playback.tick(endPlainDateTimeMs);
        playback.pause();
        return;
      }
      playback.tick(positionPlainDateTimeMs);
      syncSounds(sounds, recordings, positionPlainDateTimeMs, createSound);
      frame = requestAnimationFrame(advance);
    };
    playback.tick(positionPlainDateTimeMs);
    frame = requestAnimationFrame(advance);
    return () => {
      cancelAnimationFrame(frame);
      stopSounds(sounds);
    };
  }, [isPlaying, recordings, getMediaAddress, startPlainDateTimeMs, endPlainDateTimeMs]);
  // The playback belongs to the session, not to the room: without the room nothing would move the playhead.
  useEffect(() => () => playback.pause(), []);
}
