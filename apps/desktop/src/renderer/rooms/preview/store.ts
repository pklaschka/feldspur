/**
 * State of the room “Vorschau” that is not part of the project: what was last seen in the session (kept across room
 * changes, not across restarts), and the two settings of the view, which the app remembers on this machine. The
 * session's preview itself is project state (TanStack Query), a place someone is led to is the address
 * (`?plainDateTimeMs=`), the running playback lives in the frame.
 */
import { createRoomStore, readStored, writeStored } from "../../platform/index.ts";
import type { RememberedPreviewView } from "./rememberedPreviewView.ts";

/** What the room remembers while a session is open. */
export interface PreviewState {
  /** What was last seen, as session times; `null` until something was shown. */
  rememberedPreviewView: RememberedPreviewView | null;
  /** “Zwischenzeiten überspringen”: the montage is shown cut by episodes instead of in real time. */
  isSkippingGaps: boolean;
  /** The column “Kontext” is open. */
  isShowingContext: boolean;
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
  /** The switch “Zwischenzeiten überspringen” was turned. */
  | { type: "switchGapSkipping"; isSkippingGaps: boolean }
  /** The column “Kontext” was opened. */
  | { type: "showContext" }
  /** The column “Kontext” was closed. */
  | { type: "hideContext" }
  /** The pencil at a line or “Uhr abgleichen” leads out of the room. */
  | { type: "leaveToEdit" }
  /** The room is open again and has shown the line that was left. */
  | { type: "returnFromEditing" };

const GAP_SKIPPING_STORAGE_KEY = "feldspur.preview.isSkippingGaps";
const CONTEXT_STORAGE_KEY = "feldspur.preview.isShowingContext";
const STORED_TRUE = "true";

/** The next state of the room after an event. */
export function stepPreview(state: PreviewState, event: PreviewEvent): PreviewState {
  if (event.type === "rememberView") return { ...state, rememberedPreviewView: event.rememberedPreviewView };
  if (event.type === "switchGapSkipping") return { ...state, isSkippingGaps: event.isSkippingGaps };
  if (event.type === "showContext") return { ...state, isShowingContext: true };
  if (event.type === "hideContext") return { ...state, isShowingContext: false };
  if (event.type === "leaveToEdit") return { ...state, isAwayEditing: true };
  return { ...state, isAwayEditing: false };
}

/** The room's store. A session switch forgets what was seen; the two settings of the view stay. */
export const preview = createRoomStore<PreviewState, PreviewEvent>(
  "preview",
  {
    rememberedPreviewView: null,
    isSkippingGaps: readStored(GAP_SKIPPING_STORAGE_KEY) === STORED_TRUE,
    isShowingContext: readStored(CONTEXT_STORAGE_KEY) === STORED_TRUE,
    isAwayEditing: false,
  },
  stepPreview,
  ({ isSkippingGaps, isShowingContext }) => ({ isSkippingGaps, isShowingContext }),
);

// The two settings of the view are for this machine: written whenever one of them changes.
preview.subscribe((state, previousState) => {
  if (state.isSkippingGaps !== previousState.isSkippingGaps)
    writeStored(GAP_SKIPPING_STORAGE_KEY, String(state.isSkippingGaps));
  if (state.isShowingContext !== previousState.isShowingContext)
    writeStored(CONTEXT_STORAGE_KEY, String(state.isShowingContext));
});
