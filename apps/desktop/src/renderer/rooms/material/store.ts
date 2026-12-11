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
  enterTime: "enterTime",
  /** Moving the file into another session, or a new one. */
  session: "session",
} as const satisfies Record<string, string>;

/** A dialog that is open: what it is for and which file it is about. */
export interface FileDesk {
  task: keyof typeof FILE_TASK;
  /** The file it is about; “another device” and “another session” take several, every other dialog the first. */
  sourceIds: readonly string[];
  /** For “another device” and “another session”: the dialog starts on the new one, with the field for its name. */
  startOnNew?: boolean;
}

/** What the room remembers while a session is open. */
export interface MaterialState {
  /** The filter above the list. */
  filter: FilterId;
  /** Ids of the devices whose folded files are shown. */
  unfolded: string[];
  /** The dialog about a file that is open; the rows only say which, the room draws it once. */
  desk: FileDesk | null;
  /** Ids of the chosen files, in the order they were chosen. May name files that are gone; `chosenRows` drops them. */
  chosen: string[];
  /** The file chosen last by itself: a range (Shift) reaches from it to the next one. */
  anchor: string | null;
}

/** What can happen in the room. */
export type MaterialEvent =
  | { type: "filter"; filter: FilterId }
  /** Shows or folds the files of a device that the list leaves out by default. */
  | { type: "fold"; deviceId: string; unfolded: boolean }
  /** Opens a dialog about a file, or closes the open one (`null`). */
  | { type: "desk"; desk: FileDesk | null }
  /**
   * Chooses a file or lets it go. With `range`, every file between the one chosen last and this one is chosen too;
   * `order` is the list as it is shown, which only the page knows.
   */
  | { type: "choose"; id: string; range: boolean; order: readonly string[] }
  /** Chooses several files at once or lets them go: the box above a device's files. */
  | { type: "chooseAll"; ids: readonly string[]; on: boolean }
  /** Lets every file go. */
  | { type: "chooseNone" };

const START: MaterialState = { filter: "all", unfolded: [], desk: null, chosen: [], anchor: null };

/** The files a click with Shift adds: everything between the anchor and the clicked file, in the shown order. */
function span(order: readonly string[], anchor: string | null, id: string): readonly string[] {
  const [from, to] = [order.indexOf(anchor ?? id), order.indexOf(id)];
  if (from < 0 || to < 0) return [id];
  return order.slice(Math.min(from, to), Math.max(from, to) + 1);
}

/** Choosing one file, or a range up to it. */
function choose(state: MaterialState, event: Extract<MaterialEvent, { type: "choose" }>): void {
  if (event.range) {
    const added = span(event.order, state.anchor, event.id).filter((id) => !state.chosen.includes(id));
    state.chosen = [...state.chosen, ...added];
    return;
  }
  const had = state.chosen.includes(event.id);
  state.chosen = had ? state.chosen.filter((id) => id !== event.id) : [...state.chosen, event.id];
  state.anchor = had ? null : event.id;
}

/** The next state of the room after an event. */
export function step(state: MaterialState, event: MaterialEvent): void {
  switch (event.type) {
    case "filter":
      state.filter = event.filter;
      return;
    case "desk":
      state.desk = event.desk;
      return;
    case "fold": {
      const rest = state.unfolded.filter((id) => id !== event.deviceId);
      state.unfolded = event.unfolded ? [...rest, event.deviceId] : rest;
      return;
    }
    case "choose":
      choose(state, event);
      return;
    case "chooseAll": {
      const rest = state.chosen.filter((id) => !event.ids.includes(id));
      state.chosen = event.on ? [...rest, ...event.ids] : rest;
      return;
    }
    case "chooseNone":
      state.chosen = [];
      state.anchor = null;
  }
}

/** The store of the room “Material”. */
export const material = createRoomStore<MaterialState, MaterialEvent>("material", START, step);
