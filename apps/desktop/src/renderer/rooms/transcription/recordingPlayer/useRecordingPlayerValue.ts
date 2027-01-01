import { useSyncExternalStore } from "react";
import type { RecordingPlayer } from "./recordingPlayer.ts";
import type { RecordingPlayerSnapshot } from "../model/index.ts";

/**
 * Reads one value from the player of the open recording; the component re-renders only when that value changes, not
 * with each of the 60 position reports a second. The selector must return something compared by `Object.is` (a number,
 * a string, a boolean), such as `(snapshot) => snapshot.isPlaying` or the point in whole seconds.
 */
export function useRecordingPlayerValue<Value>(
  player: RecordingPlayer,
  select: (snapshot: RecordingPlayerSnapshot) => Value,
): Value {
  return useSyncExternalStore(player.subscribe, () => select(player.getSnapshot()));
}
