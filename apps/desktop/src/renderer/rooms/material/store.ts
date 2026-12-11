/**
 * State of the room “Material” that is not part of the project: the filter above the list and which devices show all
 * their files. Cleared when the session switches (`resetRoomStores`).
 */
import { createRoomStore } from "../../platform/index.ts";
import type { FilterId } from "./filter.ts";

/** What the room remembers while a session is open. */
export interface MaterialState {
  /** The filter above the list. */
  filter: FilterId;
  /** Ids of the devices whose folded files are shown. */
  unfolded: string[];
}

/** What can happen in the room. */
export type MaterialEvent =
  | { type: "filter"; filter: FilterId }
  /** Shows or folds the files of a device that the list leaves out by default. */
  | { type: "fold"; deviceId: string; unfolded: boolean };

const START: MaterialState = { filter: "all", unfolded: [] };

/** The next state of the room after an event. */
export function step(state: MaterialState, event: MaterialEvent): void {
  if (event.type === "filter") {
    state.filter = event.filter;
    return;
  }
  const rest = state.unfolded.filter((id) => id !== event.deviceId);
  state.unfolded = event.unfolded ? [...rest, event.deviceId] : rest;
}

/** The store of the room “Material”. */
export const material = createRoomStore<MaterialState, MaterialEvent>("material", START, step);
