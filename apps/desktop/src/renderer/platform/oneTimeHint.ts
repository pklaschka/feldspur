/**
 * Hints that appear once: a tip is shown after something happened a few times (three confirmations with the mouse),
 * and after “Verstanden” never again, also not after a restart. The count and the dismissal are a setting of this
 * machine (`stored.ts`), valid for all projects; `ui/OneTimeHint` draws the hint.
 */
import { useSyncExternalStore } from "react";
import { readStored, writeStored } from "./stored.ts";

/** What is remembered of one hint. */
interface OneTimeHintState {
  /** How often the occasion happened, counted only until the hint appears. */
  occasionCount: number;
  /** “Verstanden” was pressed: the hint never comes again. */
  isDismissed: boolean;
}

/** The hints read so far. Without storage this is all there is, and a dismissal lasts until restart. */
const statesByHintId = new Map<string, OneTimeHintState>();
const listeners = new Set<() => void>();

/**
 * A hint that appears once the occasion for it happened `neededOccasionCount` times and stays until it is dismissed;
 * after that it never shows again on this machine.
 *
 * @param hintId Names the hint in storage (`feldspur.hint.<hintId>`); one id, one hint in the whole app.
 * @param neededOccasionCount After how many occasions the hint appears.
 * @returns `isShown`: whether the hint is to be drawn now; `countOccasion`: call when the occasion happens (a
 *   confirmation with the mouse); `dismiss`: “Verstanden”.
 */
export function useOneTimeHint(hintId: string, neededOccasionCount: number) {
  const isShown = useSyncExternalStore(subscribe, () => {
    const state = getState(hintId);
    return !state.isDismissed && state.occasionCount >= neededOccasionCount;
  });
  return {
    isShown,
    countOccasion: () => {
      const state = getState(hintId);
      if (state.isDismissed || state.occasionCount >= neededOccasionCount) return;
      setState(hintId, { ...state, occasionCount: state.occasionCount + 1 });
    },
    dismiss: () => setState(hintId, { ...getState(hintId), isDismissed: true }),
  };
}

/** For tests: forgets what was read, so the next reading comes from storage again. */
export function resetOneTimeHints(): void {
  statesByHintId.clear();
}

function getState(hintId: string): OneTimeHintState {
  const known = statesByHintId.get(hintId);
  if (known) return known;
  let stored: Partial<OneTimeHintState> = {};
  try {
    stored = (JSON.parse(readStored(getStorageKey(hintId)) ?? "{}") as Partial<OneTimeHintState> | null) ?? {};
  } catch {
    // damaged storage counts as none
  }
  const state = { occasionCount: Number(stored.occasionCount) || 0, isDismissed: stored.isDismissed === true };
  statesByHintId.set(hintId, state);
  return state;
}

function getStorageKey(hintId: string) {
  return `feldspur.hint.${hintId}`;
}

function setState(hintId: string, state: OneTimeHintState): void {
  statesByHintId.set(hintId, state);
  writeStored(getStorageKey(hintId), JSON.stringify(state));
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
