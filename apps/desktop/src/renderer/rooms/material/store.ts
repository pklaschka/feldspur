/**
 * State of the room “Material” that is not part of the project: the filter above the list, which devices show all their
 * files and which dialog about a file is open. Cleared when the session switches (`resetRoomStores`).
 */
import { createRoomStore } from "../../platform/index.ts";
import type { FilterId } from "./filter.ts";

/** What a dialog of the room can be open for; each is about one file. */
const FILE_DIALOG_KIND = {
  /** Putting the file under another device, or a new one. */
  deviceMove: "deviceMove",
  /** Making an image a further image of a diary page or photo. */
  pageImage: "pageImage",
  /** Marking a recording as the continuation of another. */
  continuation: "continuation",
  /** Entering a time of day by hand. */
  timeEntry: "timeEntry",
  /** Moving the file into another session, or a new one. */
  sessionMove: "sessionMove",
} as const satisfies Record<string, string>;

/** A dialog that is open: what it is for and which file it is about. */
export interface FileDialogRequest {
  kind: keyof typeof FILE_DIALOG_KIND;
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
  unfoldedDeviceIds: string[];
  /** The dialog about a file that is open; the rows only say which, the room draws it once. */
  shownFileDialog: FileDialogRequest | null;
  /** Ids of the chosen files, in the order they were chosen. May name files that are gone; `chosenRows` drops them. */
  chosenIds: string[];
  /** The file chosen last by itself: a range (Shift) reaches from it to the next one. */
  rangeAnchorId: string | null;
}

/** What can happen in the room. */
export type MaterialEvent =
  | { type: "setFilter"; filter: FilterId }
  /** Shows or folds the files of a device that the list leaves out by default. */
  | { type: "setUnfolded"; deviceId: string; unfolded: boolean }
  /** Opens a dialog about one or more files; an open one gives way. */
  | { type: "openFileDialog"; dialog: FileDialogRequest }
  /** Closes the dialog about files that is open. */
  | { type: "closeFileDialog" }
  /**
   * Chooses a file or lets it go. With `range`, every file between the one chosen last and this one is chosen too;
   * `order` is the list as it is shown, which only the page knows.
   */
  | { type: "choose"; id: string; range: boolean; order: readonly string[] }
  /** Chooses several files at once or lets them go: the box above a device's files. */
  | { type: "chooseAll"; ids: readonly string[]; chosen: boolean }
  /** Lets every file go. */
  | { type: "chooseNone" };

const START: MaterialState = {
  filter: "all",
  unfoldedDeviceIds: [],
  shownFileDialog: null,
  chosenIds: [],
  rangeAnchorId: null,
};

/** The files a click with Shift adds: everything between the anchor and the clicked file, in the shown order. */
function rangeUpTo(order: readonly string[], rangeAnchorId: string | null, id: string): readonly string[] {
  const [from, to] = [order.indexOf(rangeAnchorId ?? id), order.indexOf(id)];
  if (from < 0 || to < 0) return [id];
  return order.slice(Math.min(from, to), Math.max(from, to) + 1);
}

/** Choosing one file, or a range up to it. */
function choose(state: MaterialState, event: Extract<MaterialEvent, { type: "choose" }>): void {
  if (event.range) {
    const added = rangeUpTo(event.order, state.rangeAnchorId, event.id).filter((id) => !state.chosenIds.includes(id));
    state.chosenIds = [...state.chosenIds, ...added];
    return;
  }
  const wasChosen = state.chosenIds.includes(event.id);
  state.chosenIds = wasChosen ? state.chosenIds.filter((id) => id !== event.id) : [...state.chosenIds, event.id];
  state.rangeAnchorId = wasChosen ? null : event.id;
}

/** The next state of the room after an event. */
export function step(state: MaterialState, event: MaterialEvent): void {
  switch (event.type) {
    case "setFilter":
      state.filter = event.filter;
      return;
    case "openFileDialog":
      state.shownFileDialog = event.dialog;
      return;
    case "closeFileDialog":
      state.shownFileDialog = null;
      return;
    case "setUnfolded": {
      const rest = state.unfoldedDeviceIds.filter((id) => id !== event.deviceId);
      state.unfoldedDeviceIds = event.unfolded ? [...rest, event.deviceId] : rest;
      return;
    }
    case "choose":
      choose(state, event);
      return;
    case "chooseAll": {
      const rest = state.chosenIds.filter((id) => !event.ids.includes(id));
      state.chosenIds = event.chosen ? [...rest, ...event.ids] : rest;
      return;
    }
    case "chooseNone":
      state.chosenIds = [];
      state.rangeAnchorId = null;
  }
}

/** The store of the room “Material”. */
export const material = createRoomStore<MaterialState, MaterialEvent>("material", START, step);
