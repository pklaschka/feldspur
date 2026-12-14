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
 * (“Feinabgleich”), named by its anchor. `anchorCheck`: a set anchor is listened to (“Anhören” on its card and in its
 * device's menu), named by its id.
 */
type TaskPanelFlow =
  | { kind: "proposalCheck"; anchorId: string }
  | { kind: "anchor"; deviceId: string }
  | { kind: "anchorRefinement"; anchorId: string }
  | { kind: "anchorCheck"; anchorId: string };

/** A point in a file, as the room's store names it: the file by its id. */
interface StoredAnchorPoint {
  sourceId: string;
  atMediaMs: number;
}

/**
 * The anchor that is being set in `AnchorFlow`, as far as the time axis shows it: the first point, in a file of the
 * device; the second point, once it was shown in a recording (`null` before that, and when a time is typed
 * instead); and how far the device's clock would be off (`anchorOffsetMs`, `null` until the second point or the time
 * is given).
 */
export interface PendingAnchor {
  deviceClockPoint: StoredAnchorPoint;
  trueTimePoint: StoredAnchorPoint | null;
  anchorOffsetMs: number | null;
}

/** What the room remembers while a session is open. */
export interface TimelineState {
  /** Zoom and scroll position of the time axis when the room was last left; `null` before that. */
  rememberedViewport: RememberedViewport | null;
  /** The task panel below the tracks is folded to its head, to leave the tracks more room. */
  isTaskPanelCollapsed: boolean;
  /**
   * The flow that stands in the place of the task; `null`: the task itself is shown. Forgotten as the room is left
   * or what the flow is about is gone (`useProposalCheck`, `useAnchorFlowDevice`, `useAnchorRefinement`, `useAnchorCheck`).
   */
  taskPanelFlow: TaskPanelFlow | null;
  /** What the flow `anchor` shows on the axis meanwhile; `null` outside of it. */
  pendingAnchor: PendingAnchor | null;
  /**
   * The devices whose clocks were synced here a moment ago (suggestion accepted, anchor set or refined): their rows
   * say so and the axis shows where their files lay before. Forgotten as the room is left.
   */
  justSyncedDeviceIds: readonly string[];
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
  | { type: "endFlow" }
  /** The anchor flow says what of the anchor in the making the axis is to show. */
  | { type: "showPendingAnchor"; pendingAnchor: PendingAnchor }
  /** Clocks were synced just now; an empty list forgets the last ones. */
  | { type: "setJustSyncedDevices"; deviceIds: readonly string[] };

const START: TimelineState = {
  rememberedViewport: null,
  isTaskPanelCollapsed: false,
  taskPanelFlow: null,
  pendingAnchor: null,
  justSyncedDeviceIds: [],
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
    case "startFlow":
      state.taskPanelFlow = event.flow;
      state.pendingAnchor = null;
      state.isTaskPanelCollapsed = false;
      break;
    case "endFlow":
      state.taskPanelFlow = null;
      state.pendingAnchor = null;
      break;
    case "showPendingAnchor":
      state.pendingAnchor = event.pendingAnchor;
      break;
    case "setJustSyncedDevices":
      state.justSyncedDeviceIds = [...event.deviceIds];
  }
}

/** The store of the room “Zeitachse”. */
export const timeline = createRoomStore<TimelineState, TimelineEvent>("timeline", START, step);
