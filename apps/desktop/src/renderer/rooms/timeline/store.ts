/**
 * State of the room “Zeitachse” that is not part of the project: where the time axis stood (zoom, scroll position)
 * when the room was last left, and whether the work area is folded. Cleared when the session switches (`resetRoomStores`).
 */
import { createRoomStore } from "../../platform/index.ts";
import type { RememberedAxisView } from "./axisView.ts";

/** What the room remembers while a session is open. */
export interface TimelineState {
  /** Zoom and scroll position of the time axis when the room was last left; `null` before that. */
  rememberedAxisView: RememberedAxisView | null;
  /** The work area below the tracks is folded to its head, to leave the tracks more room. */
  isWorkAreaCollapsed: boolean;
}

/** What can happen in the room. */
export type TimelineEvent =
  /** The room is left: keeps where the time axis stood, so it opens there again. */
  | { type: "rememberAxisView"; rememberedAxisView: RememberedAxisView }
  /** The work area is folded to its head, or unfolded again. */
  | { type: "toggleWorkArea" };

const START: TimelineState = { rememberedAxisView: null, isWorkAreaCollapsed: false };

/** The next state of the room after an event. */
export function step(state: TimelineState, event: TimelineEvent): void {
  switch (event.type) {
    case "rememberAxisView":
      state.rememberedAxisView = event.rememberedAxisView;
      break;
    case "toggleWorkArea":
      state.isWorkAreaCollapsed = !state.isWorkAreaCollapsed;
  }
}

/** The store of the room “Zeitachse”. */
export const timeline = createRoomStore<TimelineState, TimelineEvent>("timeline", START, step);
