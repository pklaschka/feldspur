/**
 * What the frame of the room “Vorschau” shows: hands it the session's preview once its page is ready, and starts it
 * anew when the preview, the volumes or the originals changed.
 */
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { SessionPreview } from "../../../../shared/api/index.ts";
import { useMediaAddress } from "../../../platform/index.ts";
import { getEmbeddedViewerSources, getLoadKey } from "./embeddedViewerLoad.ts";
import { toViewerViewState } from "../rememberedPreviewView.ts";
import { preview } from "../store.ts";
import type { EmbeddedViewerConnectionInput } from "./useEmbeddedViewerConnection.ts";
import type { SendToEmbeddedViewer } from "./useFrameMessages.ts";

/** The frame's content, for whoever talks to the frame. */
export interface FrameContent {
  /** Whether the frame has reported that it shows the preview, since `load`. */
  isLoaded: boolean;
  /** The preview the frame was given; `null` while it has none. Ask when a message arrives, not while rendering. */
  getShownSessionPreview: () => SessionPreview | null;
  /**
   * Aborts as soon as the document in the frame goes away: it is started anew, or the room is left. For work that takes
   * a while and answers this document alone.
   */
  getReloadSignal: () => AbortSignal;
  /** The page in the frame is ready: hands it the preview, now or as soon as there is one. */
  loadIntoReadyFrame: () => void;
  /** The frame reported that it shows the preview. */
  markAsLoaded: () => void;
}

/** What the room knows of the page inside the frame. */
interface FrameState {
  /** The preview it was given; `null`: none yet. */
  shownSessionPreview: SessionPreview | null;
  /** What it was given beside the preview, told by `getLoadKey`. */
  shownLoadKey: string | null;
  /** Its script has said `ready` and waits for `load`. */
  isWaitingForLoad: boolean;
}
/** A frame whose page is still starting. */
const EMPTY_FRAME: FrameState = { shownSessionPreview: null, shownLoadKey: null, isWaitingForLoad: false };

/**
 * Keeps the frame's content in step with the room: loads the session's preview at the view remembered for the
 * session, and reloads the frame when something it shows or plays changed (`getLoadKey`).
 */
export function useFrameContent(
  input: EmbeddedViewerConnectionInput,
  sendToEmbeddedViewer: SendToEmbeddedViewer,
): FrameContent {
  const { frameRef, sessionView, sessionPreview, tooltipByViewerAction } = input;
  const getMediaAddress = useMediaAddress();
  const [isLoaded, setIsLoaded] = useState(false);
  const embeddedViewerSources =
    sessionPreview && getEmbeddedViewerSources(sessionPreview.montagePreview, sessionView, getMediaAddress);
  const loadKey = sessionPreview && embeddedViewerSources && getLoadKey(sessionPreview, embeddedViewerSources);
  const frameState = useRef(EMPTY_FRAME);
  const reloadController = useRef(new AbortController());
  const { askForFocusAtLoad, keepFocusOverReload } = useFrameFocus(frameRef);

  /** Hands the waiting frame the preview the room has (if any), at the view remembered for the session. */
  const loadIntoFrame = () => {
    if (!sessionPreview || !embeddedViewerSources) return;
    const { rememberedPreviewView, isShowingContext, isAwayEditing, viewerPlaybackSettings } = preview.get();
    frameState.current = { shownSessionPreview: sessionPreview, shownLoadKey: loadKey, isWaitingForLoad: false };
    sendToEmbeddedViewer({
      type: "load",
      sessionPreview,
      viewerViewState: rememberedPreviewView && toViewerViewState(sessionPreview, rememberedPreviewView),
      takesFocusAtCurrentLine: askForFocusAtLoad(isAwayEditing),
      playbackSettings: viewerPlaybackSettings,
      ...embeddedViewerSources,
      tooltipByViewerAction,
    });
    sendToEmbeddedViewer({ type: "showContext", isShowing: isShowingContext });
    if (isAwayEditing) preview.send({ type: "returnFromEditing" });
  };

  /** Starts the frame anew: its script attaches to its document once, so new content needs a new document. */
  const reloadFrame = () => {
    frameState.current = EMPTY_FRAME;
    reloadController.current.abort();
    reloadController.current = new AbortController();
    setIsLoaded(false);
    keepFocusOverReload();
    frameRef.current?.contentWindow?.location.reload();
  };

  /**
   * Brings the frame to the preview the room has: loads it into a waiting frame, or starts a frame anew that shows
   * another.
   */
  const syncFrameWithSessionPreview = useEffectEvent(() => {
    const { shownSessionPreview, shownLoadKey, isWaitingForLoad } = frameState.current;
    if (isWaitingForLoad) loadIntoFrame();
    else if (shownSessionPreview && shownLoadKey !== loadKey) reloadFrame();
  });
  // Syncs the frame's content with the preview the query delivers and with the volume and the originals of the
  // session's view: the frame is a document of its own, so what is new reaches it only by loading or reloading it. An
  // equal key leaves the frame (and its playback) alone.
  useEffect(() => syncFrameWithSessionPreview(), [loadKey]);
  // Syncs the work still being done for the frame's document with the room being open: the document goes with the room.
  // In development (`vp run dev`) React's StrictMode runs the clean-up once right after the room has opened, and the
  // effect again: without a new controller the first document would count as gone from the start, and none of the
  // pictures it asks for would ever be sent.
  useEffect(() => {
    if (reloadController.current.signal.aborted) reloadController.current = new AbortController();
    return () => reloadController.current.abort();
  }, []);
  useFrameTooltips(tooltipByViewerAction, isLoaded, sendToEmbeddedViewer);

  return {
    isLoaded,
    getShownSessionPreview: () => frameState.current.shownSessionPreview,
    getReloadSignal: () => reloadController.current.signal,
    loadIntoReadyFrame: () => {
      frameState.current = { ...EMPTY_FRAME, isWaitingForLoad: true };
      loadIntoFrame();
    },
    markAsLoaded: () => setIsLoaded(true),
  };
}

/** Decides whether the page inside the frame shall take the keyboard focus with `load`. */
function useFrameFocus(frameRef: EmbeddedViewerConnectionInput["frameRef"]) {
  /** Where the focus was when the last `load` asked the frame to take it; `null`: it did not ask. */
  const focusedBeforeLoad = useRef<Element | null>(null);
  /** The frame is being reloaded and held the focus (or was about to take it): the new document takes it again. */
  const isFocusKeptOverReload = useRef(false);
  return {
    /** Whether the `load` about to be sent asks for the focus: the room is open again after editing, or it was kept. */
    askForFocusAtLoad: (isAwayEditing: boolean): boolean => {
      const takesFocus = isAwayEditing || isFocusKeptOverReload.current;
      isFocusKeptOverReload.current = false;
      focusedBeforeLoad.current = takesFocus ? document.activeElement : null;
      return takesFocus;
    },
    /**
     * Notes before a reload whether the frame has the focus. Back from the pencil it shows the last answer first and is
     * reloaded as soon as the corrected one is there: without this the focus would be lost on exactly the way it is
     * meant for.
     */
    keepFocusOverReload: () => {
      const { activeElement } = document;
      isFocusKeptOverReload.current = activeElement === frameRef.current || activeElement === focusedBeforeLoad.current;
    },
  };
}

/** Keeps the tooltips of a frame that stands in step with those of the app; `load` brings the first ones. */
function useFrameTooltips(
  tooltipByViewerAction: EmbeddedViewerConnectionInput["tooltipByViewerAction"],
  isLoaded: boolean,
  sendToEmbeddedViewer: SendToEmbeddedViewer,
): void {
  /** Sends the frame the tooltips as they are now. */
  const sendTooltips = useEffectEvent(() => sendToEmbeddedViewer({ type: "setTooltips", tooltipByViewerAction }));
  const tooltipsKey = JSON.stringify(tooltipByViewerAction);
  // Syncs the tooltips in the frame with the language of the app and the keyboard layout, both of which can change (the
  // layout also arrives late) while the frame stands.
  useEffect(() => {
    if (isLoaded) sendTooltips();
  }, [isLoaded, tooltipsKey]);
}
