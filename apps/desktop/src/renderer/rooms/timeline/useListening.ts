import { useEffect, useEffectEvent, useState } from "react";
import { playback, usePlayback } from "../../platform/index.ts";
import { connectToEars, startPlayers, type ListenedPair } from "./listening.ts";

/**
 * Lets the two recordings of a suggestion sound together, the reference in the left ear and the other in the right,
 * each from its starting point. Starts as the players appear. While they sound, the playhead of the time axis
 * follows the reference recording, so the red line shows where one listens. Starting the playback of the axis stops
 * the listening, and the other way round: only one of the two sounds.
 *
 * The media elements are drawn by the caller (the video shows its picture) and handed over with the two `ref`
 * callbacks; they must allow `crossOrigin`, or the sound cannot be routed to one ear. Whether the two sound is read
 * off the reference's player, which also ends the listening when its file is over.
 *
 * @returns `referenceRef`, `proposedRef`: `ref` for the two players; `isPlaying`: whether the two sound right now;
 *   `toggle`: stops them, or lets them sound again from their starting points.
 */
export function useListening(pair: ListenedPair) {
  const [reference, setReference] = useState<HTMLMediaElement | null>(null);
  const [proposed, setProposed] = useState<HTMLMediaElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const isAxisPlaying = usePlayback((state) => state.playing);
  const pause = () => {
    reference?.pause();
    proposed?.pause();
  };
  const start = () => {
    if (!reference || !proposed) return;
    playback.pause();
    startPlayers(reference, proposed, pair);
  };
  const startOnAppearing = useEffectEvent(start);

  // Each recording to its ear, once per pair of players; then listening starts.
  useEffect(() => {
    if (!reference || !proposed) return;
    const disconnect = connectToEars(reference, proposed);
    const followPlayer = () => setIsPlaying(!reference.paused && !reference.ended);
    const pauseOther = () => proposed.pause();
    for (const type of ["play", "pause", "ended"] as const) reference.addEventListener(type, followPlayer);
    reference.addEventListener("ended", pauseOther);
    startOnAppearing();
    return () => {
      for (const type of ["play", "pause", "ended"] as const) reference.removeEventListener(type, followPlayer);
      reference.removeEventListener("ended", pauseOther);
      reference.pause();
      proposed.pause();
      disconnect();
    };
  }, [reference, proposed]);

  // Only one sounds: the axis or the suggestion.
  useEffect(() => {
    if (!isAxisPlaying) return;
    reference?.pause();
    proposed?.pause();
  }, [isAxisPlaying, reference, proposed]);

  // The red line follows the reference recording while the two sound.
  const { startPlainDateTimeMs } = pair.reference;
  useEffect(() => {
    if (!isPlaying || !reference || startPlainDateTimeMs === null) return;
    let frame = 0;
    const follow = () => {
      playback.tick(startPlainDateTimeMs + reference.currentTime * 1000);
      frame = requestAnimationFrame(follow);
    };
    frame = requestAnimationFrame(follow);
    return () => cancelAnimationFrame(frame);
  }, [isPlaying, reference, startPlainDateTimeMs]);

  return {
    referenceRef: setReference,
    proposedRef: setProposed,
    isPlaying,
    toggle: () => (isPlaying ? pause() : start()),
  };
}
