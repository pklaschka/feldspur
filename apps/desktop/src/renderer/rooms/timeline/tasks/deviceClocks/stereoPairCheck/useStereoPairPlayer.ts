import { useEffect, useEffectEvent, useRef, useState } from "react";
import { SECOND_DURATION_MS } from "@feldspur/core/time";
import { playback, usePlayback } from "../../../../../platform/index.ts";
import {
  connectToEars,
  correctRightPlayerTempo,
  findPointsInStep,
  getPointsInStep,
  setEarVolumes,
  setPlayerTime,
  startPlayers,
} from "./stereoPlayers.ts";
import type { StereoPair, StereoPairSide } from "../../../model/index.ts";
import { timeline } from "../../../store.ts";

/** How `useStereoPairPlayer` lets a pair sound. */
export interface StereoPairPlayerOptions {
  /** The pair sounds as its players appear (the default); otherwise only once the shared playback plays. */
  autoStart?: boolean;
  /** The pair stops by itself this long after its starting points; `null` (the default): it plays on. */
  listenDurationMs?: number | null;
}

/**
 * Plays the two recordings of a suggestion together, the reference in the left ear and the other in the right, each
 * from its starting point, and keeps them in step. While the pane is open, the pair is what the shared playback
 * plays: “Abspielen”/“Anhalten” above the axis and the space bar stop the pair and let it go on, and the time axis
 * itself stays silent (`usePlayer` is muted). The pair starts as the players appear, with the playhead at where the
 * left recording starts; while it sounds, the playhead follows it, so the red line shows where one listens.
 * Folding the task panel stops it, so nothing sounds out of sight; so does the end of either file.
 *
 * Each recording sounds with the volume that applies to it (`StereoPairSide.appliedVolume`), as in the montage video.
 *
 * The media elements are drawn by the caller (the video shows its picture) and take `leftPlayerProps` and
 * `rightPlayerProps`; they must allow `crossOrigin`, or the sound cannot be routed to one ear.
 *
 * @param options Whether the pair sounds at once, and for how long (fine alignment listens to a short stretch on
 *   request).
 * @returns `leftPlayerProps`, `rightPlayerProps`: for the two players; `unplayableRecording`: the recording
 *   whose file cannot be played (missing original, say), `null` while both can; `restart`: lets the two sound again
 *   from their starting points.
 */
// long-function: starting, stopping, resuming and following the pair all use the same effect events (React forbids
// handing those to another hook) and the same pending start; the parts without them are `useEarVolumes` and
// `usePauseInFoldedTaskPanel`.
export function useStereoPairPlayer(pair: StereoPair, options: StereoPairPlayerOptions = {}) {
  // Read one by one: the React Compiler skips a function that destructures with defaults.
  const autoStart = options.autoStart ?? true;
  const listenDurationMs = options.listenDurationMs ?? null;
  const [leftPlayer, setLeftPlayer] = useState<HTMLMediaElement | null>(null);
  const [rightPlayer, setRightPlayer] = useState<HTMLMediaElement | null>(null);
  const [unplayableRecording, setUnplayableRecording] = useState<StereoPairSide | null>(null);
  // Calls off a start that still waits for the files to load.
  const pendingStartRef = useRef<AbortController | null>(null);
  const isPlaying = usePlayback((state) => state.playing);
  const startPoints = { leftMediaMs: pair.left.startMediaMs, rightMediaMs: pair.right.startMediaMs };

  const startAt = (points: Parameters<typeof startPlayers>[2]) => {
    if (!leftPlayer || !rightPlayer) return;
    pendingStartRef.current?.abort();
    const startAbortController = new AbortController();
    pendingStartRef.current = startAbortController;
    void startPlayers(leftPlayer, rightPlayer, points, startAbortController.signal);
  };
  const stop = () => {
    pendingStartRef.current?.abort();
    leftPlayer?.pause();
    rightPlayer?.pause();
  };
  const restart = () => {
    stop();
    if (leftPlayer) setPlayerTime(leftPlayer, startPoints.leftMediaMs);
    if (playback.get().playing) startAt(startPoints);
    else playback.play();
  };
  /**
   * Whether a short listen is over: with `listenDurationMs` set, the left recording has played that long past its
   * starting point. Always false when the pair plays on (`listenDurationMs` is `null`). The loop that follows the
   * players asks it every frame and pauses the shared playback when it turns true.
   */
  const isShortListenOver = useEffectEvent(
    () =>
      listenDurationMs !== null &&
      leftPlayer !== null &&
      leftPlayer.currentTime * SECOND_DURATION_MS >= pair.left.startMediaMs + listenDurationMs,
  );

  // Goes on where the pair stopped; from the start when it has not sounded yet or the left recording is over. A
  // short listen always starts over: its pair may have been moved since.
  const resume = useEffectEvent(() => {
    // The shared playback may have stopped since this render: a pair that does not start at once must not sound
    // because the time axis played as its players appeared.
    if (!playback.get().playing) return;
    const canGoOn = leftPlayer && rightPlayer && !leftPlayer.ended && listenDurationMs === null;
    const points = canGoOn ? getPointsInStep(leftPlayer, pair) : null;
    startAt(points ?? startPoints);
  });
  const stopAsAsked = useEffectEvent(stop);
  // Puts the playhead where the left recording begins to sound; it stays when that recording has no place on the axis.
  const showStartOnAxis = useEffectEvent(() => {
    const { startPlainDateTimeMs: fileStartPlainDateTimeMs, startMediaMs } = pair.left;
    if (fileStartPlainDateTimeMs !== null) playback.seek(fileStartPlainDateTimeMs + startMediaMs);
  });
  // Read as the players appear, not followed. A pair that waits to be asked stops what the time axis played, or it
  // would sound at once.
  const startIfAskedAtOnce = useEffectEvent(() => {
    if (autoStart) playback.play();
    else playback.pause();
  });
  // Keeps the two in step: by the tempo of the right one while they are a little apart, otherwise by restarting both at
  // points that belong together.
  const correctPairDrift = useEffectEvent(() => {
    if (!leftPlayer || !rightPlayer) return;
    const points = findPointsInStep(leftPlayer, rightPlayer, pair);
    if (points) startAt(points);
    else correctRightPlayerTempo(leftPlayer, rightPlayer, pair);
  });

  // Each recording to its ear, once per pair of players; then the shared playback plays the pair.
  useEffect(() => {
    if (!leftPlayer || !rightPlayer) return;
    const disconnect = connectToEars(leftPlayer, rightPlayer);
    showStartOnAxis();
    startIfAskedAtOnce();
    return () => {
      playback.pause();
      stopAsAsked();
      disconnect();
    };
  }, [leftPlayer, rightPlayer]);

  // After the routing above: the players are connected to the ears by then.
  useEarVolumes(leftPlayer, rightPlayer, pair);

  // The pair does what the shared playback says.
  useEffect(() => {
    if (!leftPlayer || !rightPlayer) return;
    if (isPlaying) resume();
    else stopAsAsked();
  }, [isPlaying, leftPlayer, rightPlayer]);

  usePauseInFoldedTaskPanel();

  // While the two sound, the red line follows the left recording, and the two are kept in step.
  const { startPlainDateTimeMs } = pair.left;
  // Syncs the playhead with the left player, frame by frame.
  useEffect(() => {
    if (!isPlaying || !leftPlayer) return;
    let animationFrameId = 0;
    const update = () => {
      if (startPlainDateTimeMs !== null)
        playback.tick(startPlainDateTimeMs + leftPlayer.currentTime * SECOND_DURATION_MS);
      correctPairDrift();
      if (isShortListenOver()) playback.pause();
      animationFrameId = requestAnimationFrame(update);
    };
    animationFrameId = requestAnimationFrame(update);
    return () => cancelAnimationFrame(animationFrameId);
  }, [isPlaying, leftPlayer, startPlainDateTimeMs]);

  const noteUnplayable = (recording: StereoPairSide) => {
    setUnplayableRecording(recording);
    playback.pause();
  };
  const pausePlayback = () => playback.pause();
  return {
    leftPlayerProps: { ref: setLeftPlayer, onEnded: pausePlayback, onError: () => noteUnplayable(pair.left) },
    rightPlayerProps: { ref: setRightPlayer, onEnded: pausePlayback, onError: () => noteUnplayable(pair.right) },
    unplayableRecording,
    restart,
  };
}

/**
 * Each recording with the volume that applies to it, also when its setting changes while the pair is shown. Call it
 * after the players are routed to the ears.
 */
function useEarVolumes(
  leftPlayer: HTMLMediaElement | null,
  rightPlayer: HTMLMediaElement | null,
  pair: StereoPair,
): void {
  // By value: every new view of the session brings new objects with the same numbers.
  const leftGainDb = pair.left.appliedVolume?.gainDb ?? null;
  const isLeftVolumeCompressed = pair.left.appliedVolume?.isVolumeCompressed ?? false;
  const rightGainDb = pair.right.appliedVolume?.gainDb ?? null;
  const isRightVolumeCompressed = pair.right.appliedVolume?.isVolumeCompressed ?? false;
  // Syncs the volume in each ear with the one set for its recording.
  useEffect(() => {
    if (!leftPlayer || !rightPlayer) return;
    setEarVolumes(leftPlayer, rightPlayer, {
      left: leftGainDb === null ? null : { gainDb: leftGainDb, isVolumeCompressed: isLeftVolumeCompressed },
      right: rightGainDb === null ? null : { gainDb: rightGainDb, isVolumeCompressed: isRightVolumeCompressed },
    });
  }, [leftPlayer, rightPlayer, leftGainDb, isLeftVolumeCompressed, rightGainDb, isRightVolumeCompressed]);
}

/** Nothing sounds in a folded task panel: folding it pauses the shared playback. */
function usePauseInFoldedTaskPanel(): void {
  const isTaskPanelCollapsed = timeline.useValue((state) => state.isTaskPanelCollapsed);
  // Syncs the shared playback with the task panel being folded.
  useEffect(() => {
    if (isTaskPanelCollapsed) playback.pause();
  }, [isTaskPanelCollapsed]);
}
