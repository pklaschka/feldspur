/**
 * State of the room “Zeitachse” that is not part of the project: where the time axis stood (zoom, scroll position)
 * when the room was last left, which task was open last, whether the task panel is folded, and which flow stands in
 * the place of its task.
 * Cleared when the session switches (`resetRoomStores`).
 */
import { createRoomStore } from "../../platform/index.ts";
import type { StoredAnchorPoint } from "./anchorPoints.ts";
import type { TimelineTaskId } from "./taskPaths.ts";
import type { RememberedViewport } from "./timelineViewport.ts";

/**
 * What takes the place of the task in the task panel for a while, until it is settled or left.
 * `proposalCheck`: a suggestion is listened to (“Zur Kontrolle anhören”), named by its anchor. `anchor`: an anchor
 * is set by hand for a device (“Anker setzen”). `anchorRefinement`: a set anchor or a suggestion is finely aligned
 * (“Feinabgleich”), named by its anchor. `anchorCheck`: a set anchor is listened to (“Anhören” on its card and in its
 * device's menu), named by its id.
 */
export type TaskPanelFlow =
  | { kind: "proposalCheck"; anchorId: string }
  | { kind: "anchor"; deviceId: string }
  | { kind: "anchorRefinement"; anchorId: string }
  | { kind: "anchorCheck"; anchorId: string };

/**
 * The anchor that is being set in `AnchorFlow`, as far as the time axis shows it: the first point, in a file of the
 * device; the second point, once it was shown in a recording (`null` before that, and when a time is typed
 * instead); and how far the device's clock would be off (`anchorOffsetMs`, `null` until the second point or the time
 * is given).
 */
export interface PendingAnchor {
  deviceClockPoint: StoredAnchorPoint;
  referencePoint: StoredAnchorPoint | null;
  anchorOffsetMs: number | null;
}

/** What the room remembers while a session is open. */
export interface TimelineState {
  /** Zoom and scroll position of the time axis when the room was last left; `null` before that. */
  rememberedViewport: RememberedViewport | null;
  /**
   * The task that was open last in the room (“Uhren” before any): the room opens it again when its address names no
   * task, as behind the tab “Zeitachse” in the head (`getLastOpenTimelineTaskId`).
   */
  lastOpenTaskId: TimelineTaskId;
  /** The task panel below the tracks is folded to its head, to leave the tracks more room. */
  isTaskPanelCollapsed: boolean;
  /**
   * The flow that stands in the place of the task; `null`: the task itself is shown. Forgotten as the room is left
   * or what the flow is about is gone (`useProposalCheck`, `useAnchorFlowDevice`, `useAnchorRefinement`,
   * `useAnchorCheck`). Which one the task panel shows: `findShownFlow`.
   */
  taskPanelFlow: TaskPanelFlow | null;
  /** What the flow `anchor` shows on the axis meanwhile; `null` outside of it. */
  pendingAnchor: PendingAnchor | null;
  /**
   * The recording the shared playback plays in the flow `anchor` (`useAnchorFlowPlayback`); `null` outside of it and
   * while neither of its panes shows a recording (a photo and a time that is read in it).
   */
  anchorFlowPlayedFileId: string | null;
  /**
   * The devices whose clocks were synced here a moment ago (suggestion accepted, anchor set or refined): their rows
   * say so and the axis shows where their files lay before. Forgotten as the room is left.
   */
  justSyncedDeviceIds: readonly string[];
  /**
   * The one recording the axis lets sound, chosen under “Ton hören von” below a video in the lightbox
   * (`TimelineVideoLightbox`); `null`: every recording under the playhead sounds. Only while that video is in the lightbox and
   * the recording can be heard.
   */
  onlyAudibleSourceId: string | null;
  /**
   * The diary entry that was just created in the task “Tagebuch”: its card takes the focus once, in its first field, and
   * the entry is fresh no longer. `null` otherwise; forgotten as the task is left.
   */
  freshDiaryEntryId: string | null;
}

/** What can happen in the room. */
export type TimelineEvent =
  /** The room is left: keeps where the time axis stood, so it opens there again. */
  | { type: "rememberViewport"; rememberedViewport: RememberedViewport }
  /** A task of the room was opened: the room opens it again when the address names none. */
  | { type: "rememberOpenTask"; taskId: TimelineTaskId }
  /** The task panel is folded to its head, or unfolded again. */
  | { type: "toggleTaskPanel" }
  /** A flow starts (“Anhören” on a suggestion, “Anker setzen” on a device): it takes the place of the task and of a
   * flow that was open; unfolds the panel. */
  | { type: "startFlow"; flow: TaskPanelFlow }
  /** The flow is settled, left, what it is about is gone, or the room is left: the task panel shows its task again. */
  | { type: "endFlow" }
  /** The anchor flow says what of the anchor in the making the axis is to show. */
  | { type: "showPendingAnchor"; pendingAnchor: PendingAnchor }
  /** The anchor flow says which of its recordings the shared playback plays, `null` for none. */
  | { type: "setAnchorFlowPlayedFile"; playedFileId: string | null }
  /** Clocks were synced just now; an empty list forgets the last ones. */
  | { type: "setJustSyncedDevices"; deviceIds: readonly string[] }
  /** A video in the lightbox says which recording alone the axis lets sound; `null` for all of them again. */
  | { type: "setOnlyAudibleSource"; sourceId: string | null }
  /** A diary entry was just created; `null` once its card has taken the focus. */
  | { type: "setFreshDiaryEntry"; diaryEntryId: string | null };

const START: TimelineState = {
  rememberedViewport: null,
  lastOpenTaskId: "clocks",
  isTaskPanelCollapsed: false,
  taskPanelFlow: null,
  pendingAnchor: null,
  anchorFlowPlayedFileId: null,
  justSyncedDeviceIds: [],
  onlyAudibleSourceId: null,
  freshDiaryEntryId: null,
};

/** The store of the room “Zeitachse”. */
export const timeline = createRoomStore<TimelineState, TimelineEvent>("timeline", START, applyTimelineEvent);

/** The next state of the room after an event. */
export function applyTimelineEvent(state: TimelineState, event: TimelineEvent): void {
  switch (event.type) {
    case "rememberViewport":
      state.rememberedViewport = event.rememberedViewport;
      break;
    case "rememberOpenTask":
      state.lastOpenTaskId = event.taskId;
      break;
    case "toggleTaskPanel":
      state.isTaskPanelCollapsed = !state.isTaskPanelCollapsed;
      break;
    case "startFlow":
      state.taskPanelFlow = event.flow;
      state.pendingAnchor = null;
      state.anchorFlowPlayedFileId = null;
      state.isTaskPanelCollapsed = false;
      break;
    case "endFlow":
      state.taskPanelFlow = null;
      state.pendingAnchor = null;
      state.anchorFlowPlayedFileId = null;
      break;
    case "showPendingAnchor":
      state.pendingAnchor = event.pendingAnchor;
      break;
    case "setAnchorFlowPlayedFile":
      state.anchorFlowPlayedFileId = event.playedFileId;
      break;
    case "setJustSyncedDevices":
      state.justSyncedDeviceIds = [...event.deviceIds];
      break;
    case "setOnlyAudibleSource":
      state.onlyAudibleSourceId = event.sourceId;
      break;
    case "setFreshDiaryEntry":
      state.freshDiaryEntryId = event.diaryEntryId;
  }
}

/**
 * Whether the shared playback has nothing to play: “Anker setzen” is open and neither of its panes shows a recording.
 * The axis is silent while a flow is open, so “Abspielen” rests then.
 */
export function hasNoRecordingToPlay(state: TimelineState): boolean {
  return state.taskPanelFlow?.kind === "anchor" && state.anchorFlowPlayedFileId === null;
}

/**
 * The recordings the axis lets sound: all that can, or the one chosen under “Ton hören von” below a video in the lightbox.
 * Each keeps the volume that applies to it.
 *
 * @param onlyAudibleSourceId The chosen recording (`TimelineState.onlyAudibleSourceId`); `null` for all. One that cannot
 *   sound (it has no place on the axis any more) leaves the axis silent.
 */
export function getAudibleRecordings<Recording extends { sourceId: string }>(
  playableRecordings: readonly Recording[],
  onlyAudibleSourceId: string | null,
): readonly Recording[] {
  return onlyAudibleSourceId === null
    ? playableRecordings
    : playableRecordings.filter((recording) => recording.sourceId === onlyAudibleSourceId);
}

/**
 * The task of the room that was open last in this session, “Uhren” before any: where the room's address without a task
 * leads (`shell/router.tsx`), so the tab “Zeitachse” in the head goes back to the task worked on.
 */
export function getLastOpenTimelineTaskId(): TimelineTaskId {
  return timeline.get().lastOpenTaskId;
}
