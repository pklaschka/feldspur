/**
 * State of the room “Zeitachse” that is not part of the project: where the time axis stood (zoom, scroll position)
 * when the room was last left, whether the work area is folded, which suggestion is listened to, and for which device
 * an anchor is being set. Cleared when the session switches (`resetRoomStores`).
 */
import { createRoomStore } from "../../platform/index.ts";
import type { RememberedAxisView } from "./axisView.ts";

/** What the room remembers while a session is open. */
export interface TimelineState {
  /** Zoom and scroll position of the time axis when the room was last left; `null` before that. */
  rememberedAxisView: RememberedAxisView | null;
  /** The work area below the tracks is folded to its head, to leave the tracks more room. */
  isWorkAreaCollapsed: boolean;
  /**
   * The suggestion that is listened to in the work area (“Zur Kontrolle anhören”), by its anchor; `null`: none.
   * Forgotten as the room is left or the suggestion is gone (`useListenedProposal`).
   */
  listenedProposalId: string | null;
  /**
   * The device an anchor is being set for in the work area (“Anker setzen”); `null`: none. Forgotten as the room is
   * left or the device is gone (`useAnchoredDevice`).
   */
  anchoredDeviceId: string | null;
}

/** What can happen in the room. */
export type TimelineEvent =
  /** The room is left: keeps where the time axis stood, so it opens there again. */
  | { type: "rememberAxisView"; rememberedAxisView: RememberedAxisView }
  /** The work area is folded to its head, or unfolded again. */
  | { type: "toggleWorkArea" }
  /** “Anhören” on a suggestion: the work area shows it and lets its two recordings sound; unfolds the area. */
  | { type: "listenToProposal"; anchorId: string }
  /** The suggestion is settled, left, gone, or the room is left: the work area shows its task again. */
  | { type: "stopListening" }
  /** “Anker setzen” on a device: the work area shows the two spots to tie; unfolds the area, listening ends. */
  | { type: "startAnchor"; deviceId: string }
  /** The anchor is set, given up, its device gone, or the room is left: the work area shows its task again. */
  | { type: "stopAnchor" };

const START: TimelineState = {
  rememberedAxisView: null,
  isWorkAreaCollapsed: false,
  listenedProposalId: null,
  anchoredDeviceId: null,
};

/** The next state of the room after an event. */
export function step(state: TimelineState, event: TimelineEvent): void {
  switch (event.type) {
    case "rememberAxisView":
      state.rememberedAxisView = event.rememberedAxisView;
      break;
    case "toggleWorkArea":
      state.isWorkAreaCollapsed = !state.isWorkAreaCollapsed;
      break;
    case "listenToProposal":
      state.listenedProposalId = event.anchorId;
      state.anchoredDeviceId = null;
      state.isWorkAreaCollapsed = false;
      break;
    case "stopListening":
      state.listenedProposalId = null;
      break;
    case "startAnchor":
      state.anchoredDeviceId = event.deviceId;
      state.listenedProposalId = null;
      state.isWorkAreaCollapsed = false;
      break;
    case "stopAnchor":
      state.anchoredDeviceId = null;
  }
}

/** The store of the room “Zeitachse”. */
export const timeline = createRoomStore<TimelineState, TimelineEvent>("timeline", START, step);
