/**
 * State of the room “Vorschau” that is not part of the project: what was last seen in the session (kept across room
 * changes, not across restarts), and the two settings of the view, which the app remembers on this machine. The
 * session's preview itself is project state (TanStack Query), a place someone is led to is the address
 * (`?plainDateTimeMs=`), the running playback lives in the frame.
 */
import { isMontageMode, type MontageMode } from "@feldspur/core/montage";
import { createRoomStore, readStored, writeStored } from "../../platform/index.ts";
import type { ViewerPlaybackSettings } from "@feldspur/media/viewer-runtime";
import type { RememberedPreviewView } from "./rememberedPreviewView.ts";

/** What the room remembers while a session is open. */
export interface PreviewState {
  /** What was last seen, as session times; `null` until something was shown. */
  rememberedPreviewView: RememberedPreviewView | null;
  /** In real time, or cut by episodes (“Zwischenzeiten überspringen” is on). */
  montageMode: MontageMode;
  /** The column “Kontext” is open. */
  isShowingContext: boolean;
  /**
   * How the montage is listened to (speed, volume, solo, mute): the frame starts anew with every change of the session
   * and every visit of the room, and the sound shall not jump back to full volume then. `null`: never changed.
   */
  viewerPlaybackSettings: ViewerPlaybackSettings | null;
  /**
   * The room was left through the pencil at a line or “Uhr abgleichen”: when it opens again, the focus goes to the
   * current line of the session transcript.
   */
  isAwayEditing: boolean;
}

/** What can happen in the room. */
export type PreviewEvent =
  /** The frame reported what is seen, or a jump target named where to open. */
  | { type: "rememberView"; rememberedPreviewView: RememberedPreviewView }
  /** The frame reported other playback settings. */
  | { type: "rememberPlaybackSettings"; viewerPlaybackSettings: ViewerPlaybackSettings }
  /** The switch “Zwischenzeiten überspringen” was turned. */
  | { type: "switchMontageMode"; montageMode: MontageMode }
  /** The column “Kontext” was opened. */
  | { type: "showContext" }
  /** The column “Kontext” was closed. */
  | { type: "hideContext" }
  /** The pencil at a line or “Uhr abgleichen” leads out of the room. */
  | { type: "leaveToEdit" }
  /** The room is open again and has shown the line that was left. */
  | { type: "returnFromEditing" };

const MONTAGE_MODE_STORAGE_KEY = "feldspur.preview.montageMode";
const CONTEXT_STORAGE_KEY = "feldspur.preview.isShowingContext";
const STORED_TRUE = "true";

/**
 * The room's store. A session switch forgets what was seen and which device tracks are solo or mute; the two settings of
 * the view, the speed and the volume stay.
 */
export const preview = createRoomStore<PreviewState, PreviewEvent>(
  "preview",
  {
    rememberedPreviewView: null,
    montageMode: getStoredMontageMode(),
    isShowingContext: readStored(CONTEXT_STORAGE_KEY) === STORED_TRUE,
    viewerPlaybackSettings: null,
    isAwayEditing: false,
  },
  applyPreviewEvent,
  ({ montageMode, isShowingContext, viewerPlaybackSettings }) => ({
    montageMode,
    isShowingContext,
    // The device tracks belong to the session: another one may have a camera of the same name.
    viewerPlaybackSettings: viewerPlaybackSettings && {
      ...viewerPlaybackSettings,
      soloTrackTitles: [],
      mutedTrackTitles: [],
    },
  }),
);

// The two settings of the view are for this machine: written whenever one of them changes.
preview.subscribe((state, previousState) => {
  if (state.montageMode !== previousState.montageMode) writeStored(MONTAGE_MODE_STORAGE_KEY, state.montageMode);
  if (state.isShowingContext !== previousState.isShowingContext)
    writeStored(CONTEXT_STORAGE_KEY, String(state.isShowingContext));
});

/** The kind of montage chosen last on this machine; real time when nothing (known) is stored. */
function getStoredMontageMode(): MontageMode {
  const storedMontageMode = readStored(MONTAGE_MODE_STORAGE_KEY);
  return storedMontageMode !== null && isMontageMode(storedMontageMode) ? storedMontageMode : "realtime";
}

/** The next state of the room after an event. */
function applyPreviewEvent(state: PreviewState, event: PreviewEvent): PreviewState {
  if (event.type === "rememberView") return { ...state, rememberedPreviewView: event.rememberedPreviewView };
  if (event.type === "rememberPlaybackSettings")
    return { ...state, viewerPlaybackSettings: event.viewerPlaybackSettings };
  if (event.type === "switchMontageMode")
    // The other montage has another length: the section zoomed in on would be another one there, and back again.
    return {
      ...state,
      montageMode: event.montageMode,
      rememberedPreviewView: state.rememberedPreviewView && {
        ...state.rememberedPreviewView,
        visibleTimelineRange: null,
      },
    };
  if (event.type === "showContext") return { ...state, isShowingContext: true };
  if (event.type === "hideContext") return { ...state, isShowingContext: false };
  if (event.type === "leaveToEdit") return { ...state, isAwayEditing: true };
  return { ...state, isAwayEditing: false };
}
