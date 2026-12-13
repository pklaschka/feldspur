/**
 * State of the room “Zeitachse” that is not part of the project: where the time axis stood (zoom, scroll position)
 * when the room was last left, whether the task panel is folded, and which flow stands in the place of its task.
 * Cleared when the session switches (`resetRoomStores`).
 */
import { createRoomStore } from "../../platform/index.ts";
import type { RememberedViewport } from "./timelineViewport.ts";

/**
 * What takes the place of the task in the task panel for a while, until it is settled or left.
 * `proposalCheck`: a suggestion is listened to (“Zur Kontrolle anhören”), named by its anchor. `anchor`: an anchor
 * is set by hand for a device (“Anker setzen”). `anchorRefinement`: a set anchor or a suggestion is finely aligned
 * (“Feinabgleich”), named by its anchor.
 */
type TaskPanelFlow =
  | { kind: "proposalCheck"; anchorId: string }
  | { kind: "anchor"; deviceId: string }
  | { kind: "anchorRefinement"; anchorId: string };

/** What the room remembers while a session is open. */
export interface TimelineState {
  /** Zoom and scroll position of the time axis when the room was last left; `null` before that. */
  rememberedViewport: RememberedViewport | null;
  /** The task panel below the tracks is folded to its head, to leave the tracks more room. */
  isTaskPanelCollapsed: boolean;
  /**
   * The flow that stands in the place of the task; `null`: the task itself is shown. Forgotten as the room is left
   * or what the flow is about is gone (`useProposalCheck`, `useAnchorFlowDevice`, `useAnchorRefinement`).
   */
  taskPanelFlow: TaskPanelFlow | null;
}

/** What can happen in the room. */
export type TimelineEvent =
  /** The room is left: keeps where the time axis stood, so it opens there again. */
  | { type: "rememberViewport"; rememberedViewport: RememberedViewport }
  /** The task panel is folded to its head, or unfolded again. */
  | { type: "toggleTaskPanel" }
  /** A flow starts (“Anhören” on a suggestion, “Anker setzen” on a device): it takes the place of the task and of a
   * flow that was open; unfolds the panel. */
  | { type: "startFlow"; flow: TaskPanelFlow }
  /** The flow is settled, left, what it is about is gone, or the room is left: the task panel shows its task again. */
  | { type: "endFlow" };

const START: TimelineState = { rememberedViewport: null, isTaskPanelCollapsed: false, taskPanelFlow: null };

/** The next state of the room after an event. */
export function step(state: TimelineState, event: TimelineEvent): void {
  switch (event.type) {
    case "rememberViewport":
      state.rememberedViewport = event.rememberedViewport;
      break;
    case "toggleTaskPanel":
      state.isTaskPanelCollapsed = !state.isTaskPanelCollapsed;
      break;
    case "startFlow":
      state.taskPanelFlow = event.flow;
      state.isTaskPanelCollapsed = false;
      break;
    case "endFlow":
      state.taskPanelFlow = null;
  }
}

/** The store of the room “Zeitachse”. */
export const timeline = createRoomStore<TimelineState, TimelineEvent>("timeline", START, step);
