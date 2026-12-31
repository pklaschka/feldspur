/**
 * State of the room “Material” that is not part of the project: the filter above the list, which devices show all their
 * files and which dialog about a file is open. Cleared when the session switches (`resetRoomStores`).
 */
import { createRoomStore } from "../../platform/index.ts";
import type { FilterId } from "./filter.ts";

/** A dialog that is open: what it is for and which file it is about. */
export interface FileDialogRequest {
  kind: keyof typeof FILE_DIALOG_KEYS;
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
  /**
   * Ids of the chosen files, in the order they were chosen. May name files that are gone; `getChosenSources` drops
   * them.
   */
  chosenIds: string[];
  /** The file chosen last by itself: a range (Shift) reaches from it to the next one. */
  rangeAnchorId: string | null;
  /** Chosen files are being dragged; the bar then offers itself as the place for a new device. */
  isDraggingChosen: boolean;
}

/** What can happen in the room. */
export type MaterialEvent =
  | { type: "setFilter"; filter: FilterId }
  /** Shows or folds the files of a device that the list leaves out by default. */
  | { type: "setUnfolded"; deviceId: string; isUnfolded: boolean }
  /** Opens a dialog about one or more files; an open one gives way. */
  | { type: "openFileDialog"; dialog: FileDialogRequest }
  /** Closes the dialog about files that is open. */
  | { type: "closeFileDialog" }
  /** Chooses a file that is not chosen, or takes it out of the chosen ones. */
  | { type: "toggleChosen"; id: string }
  /**
   * Chooses every file from the one chosen last up to this one (Shift). `order` is the list as it is shown, which only
   * the page knows.
   */
  | { type: "chooseRangeTo"; id: string; order: readonly string[] }
  /** Chooses this file and no other: a drag that starts on a file that is not chosen. */
  | { type: "chooseOnly"; id: string }
  /** Chooses several files at once, or none of them: the box above a device's files. */
  | { type: "chooseAll"; ids: readonly string[]; isChosen: boolean }
  /** Clears the selection. */
  | { type: "chooseNone" }
  /** A drag of the chosen files starts or ends (dropped anywhere, or given up). */
  | { type: "setDraggingChosen"; isDragging: boolean };

/** The keys of the room's file dialogs, one per dialog; each dialog is about one file. */
const FILE_DIALOG_KEYS = {
  /** What is known about the file. */
  fileDetailsDialog: "fileDetailsDialog",
  /** Putting the file under another device, or a new one. */
  deviceMoveDialog: "deviceMoveDialog",
  /** Making an image a further image of a diary page. */
  pageImageDialog: "pageImageDialog",
  /** Stacking a photo onto another that shows the same. */
  photoStackDialog: "photoStackDialog",
  /** Marking a recording as the continuation of another. */
  continuationDialog: "continuationDialog",
  /** The file's picture in the lightbox. */
  pictureLightboxDialog: "pictureLightboxDialog",
  /** A video in the lightbox, with its playback. */
  videoLightboxDialog: "videoLightboxDialog",
  /** Entering a time of day by hand. */
  timeEntryDialog: "timeEntryDialog",
  /** Moving the file into another session, or a new one. */
  sessionMoveDialog: "sessionMoveDialog",
} as const satisfies Record<string, string>;

/** The room as it opens: every file shown by the filter “all”, nothing chosen, no dialog. */
const INITIAL_MATERIAL_STATE: MaterialState = {
  filter: "all",
  unfoldedDeviceIds: [],
  shownFileDialog: null,
  chosenIds: [],
  rangeAnchorId: null,
  isDraggingChosen: false,
};

/** The store of the room “Material”. */
export const material = createRoomStore<MaterialState, MaterialEvent>(
  "material",
  INITIAL_MATERIAL_STATE,
  applyMaterialEvent,
);

/** The next state of the room after an event. */
export function applyMaterialEvent(state: MaterialState, event: MaterialEvent): void {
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
      const otherDeviceIds = state.unfoldedDeviceIds.filter((deviceId) => deviceId !== event.deviceId);
      state.unfoldedDeviceIds = event.isUnfolded ? [...otherDeviceIds, event.deviceId] : otherDeviceIds;
      return;
    }
    case "toggleChosen": {
      const wasChosen = state.chosenIds.includes(event.id);
      state.chosenIds = wasChosen
        ? state.chosenIds.filter((sourceId) => sourceId !== event.id)
        : [...state.chosenIds, event.id];
      state.rangeAnchorId = wasChosen ? null : event.id;
      return;
    }
    case "chooseRangeTo": {
      const inRange = getIdsInRange(event.order, state.rangeAnchorId, event.id);
      state.chosenIds = [...state.chosenIds, ...inRange.filter((sourceId) => !state.chosenIds.includes(sourceId))];
      return;
    }
    case "chooseOnly":
      state.chosenIds = [event.id];
      state.rangeAnchorId = event.id;
      return;
    case "chooseAll": {
      const otherChosenIds = state.chosenIds.filter((sourceId) => !event.ids.includes(sourceId));
      state.chosenIds = event.isChosen ? [...otherChosenIds, ...event.ids] : otherChosenIds;
      return;
    }
    case "chooseNone":
      state.chosenIds = [];
      state.rangeAnchorId = null;
      state.isDraggingChosen = false;
      return;
    case "setDraggingChosen":
      state.isDraggingChosen = event.isDragging;
  }
}

/** The ids from `fromId` to `toId` in `order`, both included; only `toId` if either is not in it. */
function getIdsInRange(order: readonly string[], fromId: string | null, toId: string): readonly string[] {
  const [from, to] = [order.indexOf(fromId ?? toId), order.indexOf(toId)];
  if (from < 0 || to < 0) return [toId];
  return order.slice(Math.min(from, to), Math.max(from, to) + 1);
}
