import { toMilliseconds } from "@feldspur/core/time";
import { useEffect, useEffectEvent } from "react";
import { applyVolume, playback, releaseVolume, useMediaAddress, usePlayback } from "../../platform/index.ts";
import type { AxisRange, PlayableRecording } from "../../session/index.ts";
import { AxisSounds } from "./axisSounds.ts";

/** The playhead as `advancePlayhead` moves it on. */
interface RunningPlayhead {
  positionPlainDateTimeMs: number;
  /** When it was last moved, in ms (`performance.now()`). */
  movedAtMs: number;
  /** Whether it waits for the sounds to start together (`AxisSounds.startAt`). */
  isWarmingUp: boolean;
}

/**
 * How often the sounds are looked after while the window draws nothing (minimized or covered): whoever only listens
 * hears the next recording come in all the same, and no tempo stays corrected for longer than it should.
 */
const UNSEEN_INTERVAL_DURATION_MS = toMilliseconds({ milliseconds: 100 });

/**
 * Plays the time axis while the shared playback runs: lets every recording under the playhead sound with the volume
 * that applies to it (`PlayableRecording.appliedVolume`, as in the montage video), moves the playhead with the clock
 * from where it stands (from the start of the content when it stands outside), and stops at the end of the content.
 * Several recordings start together after a warm-up of at most half a second, during which the playhead waits
 * (`playback.setWarmingUp`). A seek while playing (a click on the axis, a typed time) is taken up at the next frame and
 * starts them together again. Leaving the room stops the playback.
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
  // The recordings of the last rendering, for the reason above.
  const getLatestRecordings = useEffectEvent(() => recordings);
  // Makes the player for a recording, with the address and the volume of the last rendering.
  const createPlayer = useEffectEvent((recording: PlayableRecording) => {
    const player = new Audio();
    // Before the address: only a player loaded this way can be given its volume (`applyVolume`).
    player.crossOrigin = "anonymous";
    player.src = getMediaAddress(recording.sourceId);
    applyVolume(player, recording.appliedVolume);
    return player;
  });
  const hasContent = contentRange !== null;
  // Syncs the sounds and the playhead with the playback: while it plays, the playhead moves on with every frame.
  useEffect(() => {
    const startContentRange = getLatestContentRange();
    if (!isPlaying || isMuted || !startContentRange) return;
    const sounds = new AxisSounds<HTMLAudioElement>({
      createSound: (recording) => createPlayer(recording),
      onRelease: releaseVolume,
    });
    const positionPlainDateTimeMs = getStartPosition(startContentRange);
    const playhead: RunningPlayhead = { positionPlainDateTimeMs, movedAtMs: performance.now(), isWarmingUp: false };
    const startSoundsAtPlayhead = () => {
      sounds.startAt(getLatestRecordings(), playhead.positionPlainDateTimeMs, playhead.movedAtMs);
      playhead.isWarmingUp = true;
      playback.setWarmingUp(true);
    };
    const advance = () => {
      if (!playback.get().playing) return;
      const storedPosition = playback.get().positionPlainDateTimeMs;
      if (storedPosition !== null && storedPosition !== playhead.positionPlainDateTimeMs) {
        // Someone else moved the playhead since the last frame: go on from there.
        playhead.positionPlainDateTimeMs = storedPosition;
        playhead.movedAtMs = performance.now();
        startSoundsAtPlayhead();
      }
      advancePlayhead(playhead, sounds, getLatestRecordings(), getLatestContentRange());
    };
    const stopClocks = runWithEveryFrame(advance);
    playback.tick(positionPlainDateTimeMs);
    startSoundsAtPlayhead();
    return () => {
      stopClocks();
      sounds.stop();
      playback.setWarmingUp(false);
    };
  }, [isPlaying, isMuted, hasContent]);
  // The playback belongs to the session, not to the room: without the room nothing would move the playhead.
  useEffect(() => () => playback.pause(), []);
}

/** Where the playback starts: at the playhead, or at the start of the content when it stands outside. */
function getStartPosition({ startPlainDateTimeMs, endPlainDateTimeMs }: AxisRange): number {
  const { positionPlainDateTimeMs } = playback.get();
  const isInsideContent =
    positionPlainDateTimeMs !== null &&
    positionPlainDateTimeMs >= startPlainDateTimeMs &&
    positionPlainDateTimeMs < endPlainDateTimeMs;
  return isInsideContent ? positionPlainDateTimeMs : startPlainDateTimeMs;
}

/**
 * Moves the playhead on by the time that has passed and brings the sounds along; while the sounds warm up, it waits. At
 * the end of the content the playback stops.
 *
 * @param contentRange `null` when the content went from the axis while playing (its last time was taken back): the
 *   playhead stops where it is.
 */
function advancePlayhead(
  playhead: RunningPlayhead,
  sounds: AxisSounds<HTMLAudioElement>,
  recordings: readonly PlayableRecording[],
  contentRange: AxisRange | null,
): void {
  const nowMs = performance.now();
  if (playhead.isWarmingUp) {
    const startPosition = sounds.advanceStart(playhead.positionPlainDateTimeMs, nowMs);
    if (startPosition === null) return;
    playhead.positionPlainDateTimeMs = startPosition;
    playhead.isWarmingUp = false;
    playback.setWarmingUp(false);
  } else playhead.positionPlainDateTimeMs += nowMs - playhead.movedAtMs;
  playhead.movedAtMs = nowMs;
  const contentEndPlainDateTimeMs = contentRange?.endPlainDateTimeMs ?? playhead.positionPlainDateTimeMs;
  if (playhead.positionPlainDateTimeMs >= contentEndPlainDateTimeMs) {
    playback.tick(contentEndPlainDateTimeMs);
    playback.pause();
    return;
  }
  playhead.positionPlainDateTimeMs += sounds.follow(recordings, playhead.positionPlainDateTimeMs, nowMs);
  playback.tick(playhead.positionPlainDateTimeMs);
  // A volume changed in the sidebar while its recording sounds is heard at once.
  for (const recording of recordings) {
    const player = sounds.getSound(recording.sourceId);
    if (player) applyVolume(player, recording.appliedVolume);
  }
}

/**
 * Calls `advance` with every frame the window draws, and besides in an interval that goes on while it draws none.
 *
 * @returns What stops both.
 */
function runWithEveryFrame(advance: () => void): () => void {
  let animationFrameId = 0;
  const advanceWithFrame = () => {
    advance();
    animationFrameId = requestAnimationFrame(advanceWithFrame);
  };
  animationFrameId = requestAnimationFrame(advanceWithFrame);
  const intervalId = setInterval(advance, UNSEEN_INTERVAL_DURATION_MS);
  return () => {
    cancelAnimationFrame(animationFrameId);
    clearInterval(intervalId);
  };
}
