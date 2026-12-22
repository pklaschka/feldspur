import { useSyncExternalStore } from "react";
import type { RecordingPlayer, RecordingPlayerSnapshot } from "../recording/recordingPlayer.ts";

/**
 * Reads one value from the player of the open recording and redraws only when that value changes: the lines must not
 * redraw with each of the 60 position reports a second. `select` returns something that compares by `===` (a text, a
 * number, a truth value), never a new object.
 */
export function usePlayerValue<Value extends string | number | boolean | null>(
  player: RecordingPlayer,
  select: (snapshot: RecordingPlayerSnapshot) => Value,
): Value {
  return useSyncExternalStore(player.subscribe.bind(player), () => select(player.getSnapshot()));
}
