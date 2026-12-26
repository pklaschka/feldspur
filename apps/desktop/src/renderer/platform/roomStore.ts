/**
 * Blueprint for a room's store. A room's state (selection, running interactions such as dragging or an open step) has
 * exactly one place, and the transition sits next to it as a pure function: state and event give the next state. The
 * store itself is only the shell that holds the state, passes the event on and is cleared when the session switches.
 *
 * ```ts
 * // rooms/material/store.ts
 * export const material = createRoomStore("material", START, applyMaterialEvent);
 * // component
 * const ids = material.useValue(selectIds);
 * material.send({ type: "select", id });
 * ```
 *
 * The transition of a room may change the state like a draft (Immer) or return a new one. Reading goes through
 * selectors, pure functions with their own test in one file per room.
 */
import { produce, type Draft } from "immer";
import { useStore } from "zustand";
import { devtools } from "zustand/middleware";
import { createStore } from "zustand/vanilla";
import { playback } from "./playback.ts";

/** A room's store: read state and send events. */
export interface RoomStore<State, Event> {
  /** Sends an event to the room; the only way to change its state. */
  send: (event: Event) => void;
  /**
   * Reads in a component via a selector. The name starts with `use` and goes on: only then does the React Compiler
   * see a hook; a bare `use` it took for an ordinary call and kept the first answer forever.
   */
  useValue: <T>(select: (state: State) => T) => T;
  /** Reads outside React, for instance in a command's handler. */
  get: () => State;
  /** Calls `listener` after every change; gives back the function that stops it. */
  subscribe: (listener: (state: State, previousState: State) => void) => () => void;
}

const resets: (() => void)[] = [];

/**
 * Creates a room's store. Events need a `type` field; under that name they appear in the Redux DevTools in development
 * mode, as a log of what happened in the room.
 *
 * @param getKeptState What stays when the session switches: text someone typed that the project does not hold yet. By
 *   default nothing.
 */
export function createRoomStore<
  State extends object,
  // generic: the Redux DevTools read the name of an event from its field `type`.
  Event extends { type: string },
>(
  name: string,
  start: State,
  applyEvent: (state: Draft<State>, event: Event) => State | void,
  getKeptState: (state: State) => Partial<State> = () => ({}),
): RoomStore<State, Event> {
  const store = createStore<State>()(devtools(() => start, { name: `feldspur/${name}`, enabled: import.meta.env.DEV }));
  resets.push(() => store.setState((state) => ({ ...start, ...getKeptState(state) }), true, { type: "reset" }));
  // The transition either changes the draft or returns an entirely new state; then the new one counts. `produce` also
  // resolves drafts inside a returned state (`{ ...state, … }` holds one for every nested object): what is left of a
  // draft in the store cannot be sent to a frame or to the main process.
  const getNextState = (state: State, event: Event): State =>
    produce(state, (draft: Draft<State>) => applyEvent(draft, event) as Draft<State> | void);
  return {
    send: (event) => store.setState((state) => getNextState(state, event), true, event),
    useValue: (select) => useStore(store, select),
    get: () => store.getState(),
    subscribe: (listener) => store.subscribe(listener),
  };
}

/** Clears all room stores and the playback; the shell calls this when the session switches, in one place. */
export function resetRoomStores(): void {
  for (const reset of resets) reset();
  playback.reset();
}
