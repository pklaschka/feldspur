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

/** Playback state shared by all rooms of a session. */
export interface PlaybackState {
  /**
   * Playback position as the session's local time in milliseconds (`PlainDateTimeMs` in the core); `null` without a
   * position.
   */
  positionMs: number | null;
  playing: boolean;
}

const START: PlaybackState = { positionMs: null, playing: false };

const store = createStore<PlaybackState>()(() => START);

/** Actions on the shared playback; reading is done with `usePlayback`. */
export const playback = {
  /** Jumps to a point; playback continues or stays paused, as it was. */
  seek: (positionMs: number) => store.setState({ positionMs }),
  /** Report from the player that playback has moved on. */
  tick: (positionMs: number) => store.setState({ positionMs }),
  play: () => store.setState({ playing: true }),
  pause: () => store.setState({ playing: false }),
  /** Forgets position and running state, for instance when switching sessions. */
  reset: () => store.setState(START),
  get: (): PlaybackState => store.getState(),
};

/** Reads from the playback; the component re-renders only when the selected value changes. */
export function usePlayback<T>(select: (state: PlaybackState) => T): T {
  return useStore(store, select);
}

/** Reports every change of the position, without React; returns the function for unsubscribing. */
export function onPosition(listener: (positionMs: number | null) => void): () => void {
  return store.subscribe((state, before) => {
    if (state.positionMs !== before.positionMs) listener(state.positionMs);
  });
}
