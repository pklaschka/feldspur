/**
 * Playback: playback position and whether playback is running. It belongs to the player and changes up to 60 times per
 * second, which is why it lives outside React in a store of its own. Timeline, transcription and preview share it
 * without knowing each other. Whoever draws (the canvas timeline) subscribes to the position directly with
 * `onPosition`; components read with `usePlayback` and a selector that rarely changes.
 *
 * Outwardly there are only named actions (`playback.seek`), never `setState`.
 */
import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";
import type { PlainDateTimeMs } from "@feldspur/core/time";

/** Playback state shared by all rooms of a session. */
export interface PlaybackState {
  /**
   * Playback position on the timeline (`PlainDateTimeMs`, date and time at the session's place); `null` without a
   * position.
   */
  positionPlainDateTimeMs: PlainDateTimeMs | null;
  playing: boolean;
  /**
   * Whether it plays, but the playhead still waits for its sounds to start together. “Anhalten” is offered all the
   * same; what runs along in silence waits, too.
   */
  isWarmingUp: boolean;
}

const START: PlaybackState = { positionPlainDateTimeMs: null, playing: false, isWarmingUp: false };

const store = createStore<PlaybackState>()(() => START);

/** Actions on the shared playback; reading is done with `usePlayback`. */
export const playback = {
  /** Jumps to a point; playback continues or stays paused, as it was. */
  seek: (positionPlainDateTimeMs: PlainDateTimeMs) => store.setState({ positionPlainDateTimeMs }),
  /** Report from the player that playback has moved on. */
  tick: (positionPlainDateTimeMs: PlainDateTimeMs) => store.setState({ positionPlainDateTimeMs }),
  /** Report from the player that the playhead waits for the sounds, or that it runs. */
  setWarmingUp: (isWarmingUp: boolean) => store.setState({ isWarmingUp }),
  play: () => store.setState({ playing: true }),
  pause: () => store.setState({ playing: false }),
  /** Forgets position and running state, for instance when switching sessions. */
  reset: () => store.setState(START),
  get: (): PlaybackState => store.getState(),
  /** Reports every change of position or running state, without React; returns the function for unsubscribing. */
  subscribe: (listener: () => void): (() => void) => store.subscribe(listener),
};

/** Reads from the playback; the component re-renders only when the selected value changes. */
export function usePlayback<T>(select: (state: PlaybackState) => T): T {
  return useStore(store, select);
}

/** Reports every change of the position, without React; returns the function for unsubscribing. */
export function onPosition(listener: (positionPlainDateTimeMs: PlainDateTimeMs | null) => void): () => void {
  return store.subscribe((state, before) => {
    if (state.positionPlainDateTimeMs !== before.positionPlainDateTimeMs) listener(state.positionPlainDateTimeMs);
  });
}
