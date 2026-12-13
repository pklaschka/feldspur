/**
 * State of the room “Zeitachse” that is not part of the project: where the time axis stood (zoom, scroll position)
 * when the room was last left, whether the task panel is folded, which suggestion is listened to, and for which device
 * an anchor is being set. Cleared when the session switches (`resetRoomStores`).
 */
import { createRoomStore } from "../../platform/index.ts";
import type { RememberedViewport } from "./timelineViewport.ts";

/** What the room remembers while a session is open. */
export interface TimelineState {
  /** Zoom and scroll position of the time axis when the room was last left; `null` before that. */
  rememberedViewport: RememberedViewport | null;
  /** The task panel below the tracks is folded to its head, to leave the tracks more room. */
  isTaskPanelCollapsed: boolean;
  /**
   * The suggestion that is listened to in the task panel (“Zur Kontrolle anhören”), by its anchor; `null`: none.
   * Forgotten as the room is left or the suggestion is gone (`useProposalCheck`).
   */
  listenedProposalId: string | null;
  /**
   * The device an anchor is being set for in the task panel (“Anker setzen”); `null`: none. Forgotten as the room is
   * left or the device is gone (`useAnchoredDevice`).
   */
  anchoredDeviceId: string | null;
}

/** What can happen in the room. */
export type TimelineEvent =
  /** The room is left: keeps where the time axis stood, so it opens there again. */
  | { type: "rememberViewport"; rememberedViewport: RememberedViewport }
  /** The task panel is folded to its head, or unfolded again. */
  | { type: "toggleTaskPanel" }
  /** “Anhören” on a suggestion: the task panel shows it and lets its two recordings sound; unfolds the panel. */
  | { type: "listenToProposal"; anchorId: string }
  /** The suggestion is settled, left, gone, or the room is left: the task panel shows its task again. */
  | { type: "stopListening" }
  /** “Anker setzen” on a device: the task panel shows the two spots to tie; unfolds the panel, listening ends. */
  | { type: "startAnchor"; deviceId: string }
  /** The anchor is set, given up, its device gone, or the room is left: the task panel shows its task again. */
  | { type: "stopAnchor" };

const START: TimelineState = {
  rememberedViewport: null,
  isTaskPanelCollapsed: false,
  listenedProposalId: null,
  anchoredDeviceId: null,
};

/** The next state of the room after an event. */
export function step(state: TimelineState, event: TimelineEvent): void {
  switch (event.type) {
    case "rememberViewport":
      state.rememberedViewport = event.rememberedViewport;
      break;
    case "toggleTaskPanel":
      state.isTaskPanelCollapsed = !state.isTaskPanelCollapsed;
      break;
    case "listenToProposal":
      state.listenedProposalId = event.anchorId;
      state.anchoredDeviceId = null;
      state.isTaskPanelCollapsed = false;
      break;
    case "stopListening":
      state.listenedProposalId = null;
      break;
    case "startAnchor":
      state.anchoredDeviceId = event.deviceId;
      state.listenedProposalId = null;
      state.isTaskPanelCollapsed = false;
      break;
    case "stopAnchor":
      state.anchoredDeviceId = null;
  }
}

/** The store of the room “Zeitachse”. */
export const timeline = createRoomStore<TimelineState, TimelineEvent>("timeline", START, step);
