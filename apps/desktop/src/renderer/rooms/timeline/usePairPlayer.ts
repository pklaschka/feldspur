import { useEffect, useEffectEvent, useRef, useState } from "react";
import { playback, usePlayback } from "../../platform/index.ts";
import {
  connectToEars,
  findPointsInStep,
  getPointsInStep,
  setPlayerTime,
  startPlayers,
  type ListenedPair,
  type ListenedRecording,
} from "./listenedPair.ts";
import { timeline } from "./store.ts";

/**
 * Plays the two recordings of a suggestion together, the reference in the left ear and the other in the right, each
 * from its starting point, and keeps them in step. While the pane is open, the pair is what the shared playback
 * plays: “Abspielen”/“Anhalten” above the axis and the space bar stop the pair and let it go on, and the time axis
 * itself stays silent (`usePlayer` rests). The pair starts as the players appear, with the playhead at where the
 * reference starts; while it sounds, the playhead follows the reference, so the red line shows where one listens.
 * Folding the task panel stops it, so nothing sounds out of sight; so does the end of either file.
 *
 * The media elements are drawn by the caller (the video shows its picture) and take `referencePlayerProps` and
 * `proposedPlayerProps`; they must allow `crossOrigin`, or the sound cannot be routed to one ear.
 *
 * @returns `referencePlayerProps`, `proposedPlayerProps`: for the two players; `unplayableRecording`: the recording
 *   whose file cannot be played (missing original, say), `null` while both can; `restart`: lets the two sound again
 *   from their starting points.
 */
// long-function: one pair of players and its life; split into hooks, each part would need the players, the pending
// start and the effect events handed over, and effect events must not be handed on.
export function usePairPlayer(pair: ListenedPair) {
  const [reference, setReference] = useState<HTMLMediaElement | null>(null);
  const [proposed, setProposed] = useState<HTMLMediaElement | null>(null);
  const [unplayableRecording, setUnplayableRecording] = useState<ListenedRecording | null>(null);
  // Calls off a start that still waits for the files to load.
  const pendingStart = useRef<AbortController | null>(null);
  const isPlaying = usePlayback((state) => state.playing);
  const isTaskPanelCollapsed = timeline.useValue((state) => state.isTaskPanelCollapsed);
  const startPoints = { referenceMediaMs: pair.reference.startMediaMs, proposedMediaMs: pair.proposed.startMediaMs };

  const startAt = (points: Parameters<typeof startPlayers>[2]) => {
    if (!reference || !proposed) return;
    pendingStart.current?.abort();
    const controller = new AbortController();
    pendingStart.current = controller;
    void startPlayers(reference, proposed, points, controller.signal);
  };
  const stop = () => {
    pendingStart.current?.abort();
    reference?.pause();
    proposed?.pause();
  };
  const restart = () => {
    stop();
    if (reference) setPlayerTime(reference, startPoints.referenceMediaMs);
    if (playback.get().playing) startAt(startPoints);
    else playback.play();
  };
  // Goes on where the pair stopped; from the start when it has not sounded yet or the reference is over.
  const resume = useEffectEvent(() => {
    const points = reference && proposed && !reference.ended ? getPointsInStep(reference, pair) : null;
    startAt(points ?? startPoints);
  });
  const stopAsAsked = useEffectEvent(stop);
  const showStartOnAxis = useEffectEvent(() => {
    const { startPlainDateTimeMs: fileStartPlainDateTimeMs, startMediaMs } = pair.reference;
    if (fileStartPlainDateTimeMs !== null) playback.seek(fileStartPlainDateTimeMs + startMediaMs);
  });
  const restartInStep = useEffectEvent(() => {
    const points = reference && proposed && findPointsInStep(reference, proposed, pair);
    if (points) startAt(points);
  });

  // Each recording to its ear, once per pair of players; then the shared playback plays the pair.
  useEffect(() => {
    if (!reference || !proposed) return;
    const disconnect = connectToEars(reference, proposed);
    showStartOnAxis();
    playback.play();
    return () => {
      playback.pause();
      stopAsAsked();
      disconnect();
    };
  }, [reference, proposed]);

  // The pair does what the shared playback says.
  useEffect(() => {
    if (!reference || !proposed) return;
    if (isPlaying) resume();
    else stopAsAsked();
  }, [isPlaying, reference, proposed]);

  // Nothing sounds in a folded task panel.
  useEffect(() => {
    if (isTaskPanelCollapsed) playback.pause();
  }, [isTaskPanelCollapsed]);

  // While the two sound, the red line follows the reference, and the two are kept in step.
  const { startPlainDateTimeMs } = pair.reference;
  useEffect(() => {
    if (!isPlaying || !reference) return;
    let frame = 0;
    const follow = () => {
      if (startPlainDateTimeMs !== null) playback.tick(startPlainDateTimeMs + reference.currentTime * 1000);
      restartInStep();
      frame = requestAnimationFrame(follow);
    };
    frame = requestAnimationFrame(follow);
    return () => cancelAnimationFrame(frame);
  }, [isPlaying, reference, startPlainDateTimeMs]);

  const noteUnplayable = (recording: ListenedRecording) => {
    setUnplayableRecording(recording);
    playback.pause();
  };
  const pausePlayback = () => playback.pause();
  return {
    referencePlayerProps: { ref: setReference, onEnded: pausePlayback, onError: () => noteUnplayable(pair.reference) },
    proposedPlayerProps: { ref: setProposed, onEnded: pausePlayback, onError: () => noteUnplayable(pair.proposed) },
    unplayableRecording,
    restart,
  };
}
