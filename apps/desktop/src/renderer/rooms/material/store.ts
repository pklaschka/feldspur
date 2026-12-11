/**
 * State of the room “Material” that is not part of the project: the filter above the list, which devices show all their
 * files and which dialog about a file is open. Cleared when the session switches (`resetRoomStores`).
 */
import { createRoomStore } from "../../platform/index.ts";
import type { FilterId } from "./filter.ts";

/** What a dialog of the room can be open for; each is about one file. */
const FILE_TASK = {
  /** Putting the file under another device, or a new one. */
  move: "move",
  /** Making an image a further image of a diary page or photo. */
  page: "page",
  /** Marking a recording as the continuation of another. */
  follows: "follows",
  /** Entering a time of day by hand. */
  timeEntry: "timeEntry",
} as const satisfies Record<string, string>;

/** A dialog that is open: what it is for and which file it is about. */
export interface FileDesk {
  task: keyof typeof FILE_TASK;
  sourceId: string;
}

/** What the room remembers while a session is open. */
export interface MaterialState {
  /** The filter above the list. */
  filter: FilterId;
  /** Ids of the devices whose folded files are shown. */
  unfolded: string[];
  /** The dialog about a file that is open; the rows only say which, the room draws it once. */
  desk: FileDesk | null;
}

/** What can happen in the room. */
export type MaterialEvent =
  | { type: "filter"; filter: FilterId }
  /** Shows or folds the files of a device that the list leaves out by default. */
  | { type: "fold"; deviceId: string; unfolded: boolean }
  /** Opens a dialog about a file, or closes the open one (`null`). */
  | { type: "desk"; desk: FileDesk | null };

const START: MaterialState = { filter: "all", unfolded: [], desk: null };

/** The next state of the room after an event. */
export function step(state: MaterialState, event: MaterialEvent): void {
  if (event.type === "filter") {
    state.filter = event.filter;
    return;
  }
  if (event.type === "desk") {
    state.desk = event.desk;
    return;
  }
  const rest = state.unfolded.filter((id) => id !== event.deviceId);
  state.unfolded = event.unfolded ? [...rest, event.deviceId] : rest;
}

/** The store of the room “Material”. */
export const material = createRoomStore<MaterialState, MaterialEvent>("material", START, step);
