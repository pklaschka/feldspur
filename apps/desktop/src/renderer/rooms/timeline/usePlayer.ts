import { useEffect, useEffectEvent } from "react";
import { applyVolume, playback, releaseVolume, useMediaAddress, usePlayback } from "../../platform/index.ts";
import { stopSounds, syncSounds, type AxisRange, type PlayableRecording } from "../../session/index.ts";

/**
 * Plays the time axis while the shared playback runs: moves the playhead with the clock from where it stands (from
 * the start of the content when it stands outside), lets every recording under it sound with the volume that applies
 * to it (`PlayableRecording.appliedVolume`, as in the montage video), and stops at the end of the content. A seek while
 * playing (a click on the axis, a typed time) is taken up at the next frame. Leaving the room stops the playback.
 *
 * @param contentRange From when to when the session's content reaches; `null` while nothing has a position, and then
 *   the axis stays silent.
 * @param isMuted Something else plays through the shared playback right now (the two recordings of a suggestion,
 *   `useStereoPairPlayer`): the axis stays silent and leaves the playhead alone.
 */
export function usePlayer(
  recordings: readonly PlayableRecording[],
  contentRange: AxisRange | null,
  isMuted: boolean,
): void {
  const getMediaAddress = useMediaAddress();
  const isPlaying = usePlayback((state) => state.playing);
  // Recordings and content are read anew at every frame, not handed to the effect: a new view of the session while
  // playing (fetched again, a clock synced) must not start every sound anew.
  const getLatestContentRange = useEffectEvent(() => contentRange);
  const createPlayer = (recording: PlayableRecording) => {
    const player = new Audio();
    // Before the address: only a player loaded this way can be given its volume (`applyVolume`).
    player.crossOrigin = "anonymous";
    player.src = getMediaAddress(recording.sourceId);
    applyVolume(player, recording.appliedVolume);
    return player;
  };
  // Lets the recordings that lie under the playhead sound, with the recordings and volumes of the last rendering.
  const syncSoundsAt = useEffectEvent((sounds: Map<string, HTMLAudioElement>, positionPlainDateTimeMs: number) => {
    syncSounds(sounds, recordings, positionPlainDateTimeMs, createPlayer, releaseVolume);
    // A volume changed in the sidebar while its recording sounds is heard at once.
    for (const recording of recordings) {
      const player = sounds.get(recording.sourceId);
      if (player) applyVolume(player, recording.appliedVolume);
    }
  });
  const hasContent = contentRange !== null;
  // Syncs the sounds and the playhead with the playback: while it plays, the playhead moves on with every frame.
  useEffect(() => {
    const startContentRange = getLatestContentRange();
    if (!isPlaying || isMuted || !startContentRange) return;
    const sounds = new Map<string, HTMLAudioElement>();
    const { startPlainDateTimeMs, endPlainDateTimeMs } = startContentRange;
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
      // The content went from the axis while playing (its last time was taken back): the playhead stops where it is.
      const contentEndPlainDateTimeMs = getLatestContentRange()?.endPlainDateTimeMs ?? positionPlainDateTimeMs;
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
      stopSounds(sounds, releaseVolume);
    };
  }, [isPlaying, isMuted, hasContent]);
  // The playback belongs to the session, not to the room: without the room nothing would move the playhead.
  useEffect(() => () => playback.pause(), []);
}
