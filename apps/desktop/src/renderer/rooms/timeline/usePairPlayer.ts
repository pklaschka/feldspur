import { useEffect, useEffectEvent, useRef, useState, type SyntheticEvent } from "react";
import { playback, usePlayback } from "../../platform/index.ts";
import {
  connectToEars,
  findPointsInStep,
  startPlayers,
  type ListenedPair,
  type ListenedRecording,
} from "./listenedPair.ts";
import { timeline } from "./store.ts";

/**
 * Plays the two recordings of a suggestion together, the reference in the left ear and the other in the right, each
 * from its starting point, and keeps them in step. Starts as the players appear and sets the playhead of the time
 * axis to where the reference starts; while they sound, the playhead follows the reference, so the red line shows
 * where one listens. Only one thing sounds at a time: playing the axis stops the pair, starting the pair stops the
 * axis. Folding the work area stops the pair too, so nothing sounds out of sight.
 *
 * The media elements are drawn by the caller (the video shows its picture) and take `referencePlayerProps` and
 * `proposedPlayerProps`; they must allow `crossOrigin`, or the sound cannot be routed to one ear. Whether the pair
 * sounds is read off the reference's player. When either file is over, both stop.
 *
 * @returns `referencePlayerProps`, `proposedPlayerProps`: for the two players; `isPlaying`: whether the two sound
 *   right now; `unplayableRecording`: the recording whose file cannot be played (missing original, say), `null` while
 *   both can; `toggle`: stops the two, or lets them sound again from their starting points.
 */
// long-function: one pair of players and its life; split into hooks, each part would need the players, the pending
// start and the effect events handed over, and effect events must not be handed on.
export function usePairPlayer(pair: ListenedPair) {
  const [reference, setReference] = useState<HTMLMediaElement | null>(null);
  const [proposed, setProposed] = useState<HTMLMediaElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [unplayableRecording, setUnplayableRecording] = useState<ListenedRecording | null>(null);
  // Calls off a start that still waits for the files to load.
  const pendingStart = useRef<AbortController | null>(null);
  const isAxisPlaying = usePlayback((state) => state.playing);
  const isWorkAreaCollapsed = timeline.useValue((state) => state.isWorkAreaCollapsed);

  const startAt = (points: Parameters<typeof startPlayers>[2]) => {
    if (!reference || !proposed) return;
    pendingStart.current?.abort();
    const controller = new AbortController();
    pendingStart.current = controller;
    void startPlayers(reference, proposed, points, controller.signal);
  };
  const start = () => {
    playback.pause();
    const { startPlainDateTimeMs } = pair.reference;
    if (startPlainDateTimeMs !== null) playback.seek(startPlainDateTimeMs + pair.reference.startMediaMs);
    startAt({ referenceMediaMs: pair.reference.startMediaMs, proposedMediaMs: pair.proposed.startMediaMs });
  };
  const stop = () => {
    pendingStart.current?.abort();
    reference?.pause();
    proposed?.pause();
  };
  const startAsTheyAppear = useEffectEvent(start);
  const stopAsTheyGo = useEffectEvent(stop);
  const restartInStep = useEffectEvent(() => {
    const points = reference && proposed && findPointsInStep(reference, proposed, pair);
    if (points) startAt(points);
  });

  // Each recording to its ear, once per pair of players; then the two start.
  useEffect(() => {
    if (!reference || !proposed) return;
    const disconnect = connectToEars(reference, proposed);
    startAsTheyAppear();
    return () => {
      stopAsTheyGo();
      disconnect();
    };
  }, [reference, proposed]);

  // Only one sounds: the axis or the pair; and nothing sounds in a folded work area.
  const mustBeQuiet = isAxisPlaying || isWorkAreaCollapsed;
  useEffect(() => {
    if (mustBeQuiet) stopAsTheyGo();
  }, [mustBeQuiet]);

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

  const followReference = (event: SyntheticEvent<HTMLMediaElement>) =>
    setIsPlaying(!event.currentTarget.paused && !event.currentTarget.ended);
  const noteUnplayable = (recording: ListenedRecording) => {
    setUnplayableRecording(recording);
    stop();
  };
  return {
    referencePlayerProps: {
      ref: setReference,
      onPlay: followReference,
      onPause: followReference,
      onEnded: stop,
      onError: () => noteUnplayable(pair.reference),
    },
    proposedPlayerProps: { ref: setProposed, onEnded: stop, onError: () => noteUnplayable(pair.proposed) },
    isPlaying,
    unplayableRecording,
    toggle: () => (isPlaying ? stop() : start()),
  };
}
