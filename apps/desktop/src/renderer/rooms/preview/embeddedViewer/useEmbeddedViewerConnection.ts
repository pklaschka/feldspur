/**
 * The connection between the room “Vorschau” and the embedded viewer in its `<iframe>`: hands it the session's preview
 * once it is ready, reloads it when the preview's content changed, remembers what is seen, delivers pictures, and leads
 * out of the room where a line asks for it. Everything goes as messages (`messages.ts`); the frame has no bridge.
 */
import type { PlainDateTimeMs } from "@feldspur/core/time";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { SessionPreview, SessionView } from "../../../../shared/api.ts";
import { HELP_COMMANDS, runCommand } from "../../../commands/index.ts";
import { playback, renderImageRefJPEG, useMediaAddress, usePDFPagePainter } from "../../../platform/index.ts";
import { getDeviceClockSyncAddress, getEditAddress, getMaterialRoomAddress } from "../editAddress.ts";
import { getEmbeddedViewerSources } from "../embeddedViewerLoad.ts";
import { getViewAtPlainDateTimeMs, toRememberedPreviewView, toViewerViewState } from "../rememberedPreviewView.ts";
import { preview } from "../store.ts";
import { useLeaveToEditFunction } from "../useLeaveToEditFunction.ts";
import type { EmbeddedViewerActionName, FromEmbeddedViewerMessage, ToEmbeddedViewerMessage } from "./messages.ts";

/**
 * How wide a picture of the session transcript is drawn at most, in px: the column of the session transcript at its
 * widest (36 % of a 2560 px window) on a screen with two device pixels per px, rounded up. The lightbox of the viewer
 * enlarges the same picture.
 */
const PICTURE_MAX_WIDTH_PX = 2000;

/**
 * The origin messages to the frame are addressed to. The packed app is loaded from a file, where Chromium accepts no
 * origin as the target of a message but `*`; the frame is still the only receiver, since the message is posted to its
 * window alone.
 */
const getFrameTargetOrigin = () => (location.protocol === "file:" ? "*" : location.origin);

/** What the room gives the connection. */
export interface EmbeddedViewerConnectionInput {
  frameRef: RefObject<HTMLIFrameElement | null>;
  sessionView: SessionView;
  /** The preview to show; `null` while there is nothing the viewer could show (the frame then waits, empty). */
  sessionPreview: SessionPreview | null;
  /**
   * The session time the address names (`?plainDateTimeMs=`): the room opens there, and goes there when the address
   * names a new one while it is open. `undefined`: the address names none, the remembered view counts.
   */
  arrivalPlainDateTimeMs: PlainDateTimeMs | undefined;
  /** Tooltips of the frame's controls that are commands of the app, by action. */
  tooltipByViewerAction: Partial<Record<EmbeddedViewerActionName, string>>;
}

/** What the connection gives the room. */
export interface EmbeddedViewerConnection {
  /** Whether the frame has taken in the preview and shows it (it reported its view at least once since `load`). */
  isLoaded: boolean;
  /** Sends a message to the frame; lost while the frame is not there. */
  sendToEmbeddedViewer: (message: ToEmbeddedViewerMessage, transfer?: Transferable[]) => void;
}

/**
 * Keeps the embedded viewer in step with the room: loads the session's preview into the frame at the view remembered
 * for the session, reloads the frame when the preview's content changed (`contentKey`), remembers what the frame
 * reports as seen, answers its requests for pictures, and follows the pencil, “Uhr abgleichen”, “Im Material zeigen”
 * and “Alle Tasten” out of the frame. Pauses the playback when the room is left. Call it once, beside the `<iframe>`.
 */
// long-function: the handlers share the frame's window and what it shows; each kind of message is one short branch
export function useEmbeddedViewerConnection(input: EmbeddedViewerConnectionInput): EmbeddedViewerConnection {
  const { frameRef, sessionView, sessionPreview, arrivalPlainDateTimeMs, tooltipByViewerAction } = input;
  const sessionId = sessionView.session.id;
  const navigate = useNavigate();
  const leaveToEdit = useLeaveToEditFunction();
  const getMediaAddress = useMediaAddress();
  const paintPDFPage = usePDFPagePainter();
  const [isLoaded, setIsLoaded] = useState(false);
  /** What the frame shows (`null`: nothing yet), and whether its script waits for `load`. */
  const frameState = useRef<{ shownSessionPreview: SessionPreview | null; isWaitingForLoad: boolean }>({
    shownSessionPreview: null,
    isWaitingForLoad: false,
  });

  const sendToEmbeddedViewer = (message: ToEmbeddedViewerMessage, transfer: Transferable[] = []) =>
    frameRef.current?.contentWindow?.postMessage(message, getFrameTargetOrigin(), transfer);

  /** Hands the waiting frame a preview, at the view remembered for the session. */
  const loadIntoFrame = (loadedSessionPreview: SessionPreview) => {
    const { rememberedPreviewView, isShowingContext, isAwayEditing } = preview.get();
    frameState.current = { shownSessionPreview: loadedSessionPreview, isWaitingForLoad: false };
    sendToEmbeddedViewer({
      type: "load",
      sessionPreview: loadedSessionPreview,
      viewerViewState:
        rememberedPreviewView && toViewerViewState(loadedSessionPreview.montagePreview, rememberedPreviewView),
      takesFocusAtCurrentLine: isAwayEditing,
      ...getEmbeddedViewerSources(loadedSessionPreview.montagePreview, sessionView, getMediaAddress),
      tooltipByViewerAction,
    });
    sendToEmbeddedViewer({ type: "showContext", isShowing: isShowingContext });
    if (isAwayEditing) preview.send({ type: "returnFromEditing" });
  };

  /** Starts the frame anew: its script attaches to its document once, so new content needs a new document. */
  const reloadFrame = () => {
    frameState.current = { shownSessionPreview: null, isWaitingForLoad: false };
    setIsLoaded(false);
    frameRef.current?.contentWindow?.location.reload();
  };

  /** Brings the frame to the preview the room has: loads it into a waiting frame, or starts a frame anew that shows another. */
  const syncFrameWithSessionPreview = useEffectEvent(() => {
    const { shownSessionPreview, isWaitingForLoad } = frameState.current;
    if (isWaitingForLoad) {
      if (sessionPreview) loadIntoFrame(sessionPreview);
    } else if (shownSessionPreview && shownSessionPreview.contentKey !== sessionPreview?.contentKey) reloadFrame();
  });
  const contentKey = sessionPreview?.contentKey ?? null;
  // Syncs the frame's content with the preview the query delivers: the frame is a document of its own, so a new
  // `contentKey` reaches it only by loading or reloading it. An equal key leaves the frame (and its playback) alone.
  useEffect(() => syncFrameWithSessionPreview(), [contentKey]);

  /** Makes the session time the address names the place to show: remembered for `load`, and sought in a frame that already shows the preview. */
  const showArrival = useEffectEvent((plainDateTimeMs: PlainDateTimeMs) => {
    preview.send({ type: "rememberView", rememberedPreviewView: getViewAtPlainDateTimeMs(plainDateTimeMs) });
    if (frameState.current.shownSessionPreview) sendToEmbeddedViewer({ type: "seek", plainDateTimeMs });
  });
  // Syncs the place shown in the frame with the jump target in the address: the frame is outside React, and the
  // address is the source of the place only at the moment it names a new one, so an effect follows it.
  useEffect(() => {
    if (arrivalPlainDateTimeMs !== undefined) showArrival(arrivalPlainDateTimeMs);
  }, [arrivalPlainDateTimeMs]);

  /** Draws a picture the frame needs and sends it; `null` when it cannot be drawn. */
  const deliverPicture = async (pictureIndex: number) => {
    const picture = frameState.current.shownSessionPreview?.pictures[pictureIndex];
    if (!picture) return;
    try {
      const jpegBytes = await renderImageRefJPEG(picture, {
        isPDF: picture.isPDF,
        mediaAddress: getMediaAddress(picture.sourceId),
        paintPDFPage,
        maxWidthPx: PICTURE_MAX_WIDTH_PX,
      });
      sendToEmbeddedViewer({ type: "picture", pictureIndex, jpegBytes: jpegBytes.buffer }, [jpegBytes.buffer]);
    } catch {
      // The frame shows its placeholder (“Bild lässt sich hier nicht zeigen”); the cause is the file's, not the room's.
      sendToEmbeddedViewer({ type: "picture", pictureIndex, jpegBytes: null });
    }
  };

  /** Takes in what the frame reports as seen: remembers it and moves the playback all rooms share. */
  const rememberView = (message: Extract<FromEmbeddedViewerMessage, { type: "viewChanged" }>) => {
    const shownSessionPreview = frameState.current.shownSessionPreview;
    if (!shownSessionPreview) return;
    setIsLoaded(true);
    const rememberedPreviewView = toRememberedPreviewView(shownSessionPreview.montagePreview, message.viewerViewState);
    if (!rememberedPreviewView) return;
    preview.send({ type: "rememberView", rememberedPreviewView });
    // Only the position: the time axis must not start playing after a change of room.
    playback.tick(rememberedPreviewView.positionPlainDateTimeMs);
  };

  /** Does what a message from the frame asks for. */
  const handleMessage = useEffectEvent((message: FromEmbeddedViewerMessage) => {
    const shownSessionPreview = frameState.current.shownSessionPreview;
    if (message.type === "ready") {
      frameState.current = { shownSessionPreview: null, isWaitingForLoad: true };
      if (sessionPreview) loadIntoFrame(sessionPreview);
    } else if (message.type === "viewChanged") rememberView(message);
    else if (message.type === "contextShown")
      preview.send({ type: message.isShowing ? "showContext" : "hideContext" });
    else if (message.type === "editRequested") {
      const origin = shownSessionPreview?.lineOrigins[message.lineIndex];
      if (origin) leaveToEdit(getEditAddress(sessionId, origin));
    } else if (message.type === "deviceClockSyncRequested") {
      const origin = shownSessionPreview?.lineOrigins[message.lineIndex];
      if (origin && origin.kind !== "episode" && origin.kind !== "diary")
        leaveToEdit(getDeviceClockSyncAddress(sessionId, origin.id));
    } else if (message.type === "missingOriginalsRequested") void navigate(getMaterialRoomAddress(sessionId));
    else if (message.type === "keySheetRequested") runCommand(HELP_COMMANDS.keys);
    else if (message.type === "pictureNeeded") void deliverPicture(message.pictureIndex);
    // `unplayable`: the frame says it in the picture itself; the room has nothing to add.
  });
  // Syncs a listener on the app's window with the frame being there: messages of the frame arrive at the window of
  // the app. Only what the frame's own window sends from the app's origin counts.
  useEffect(() => {
    const handleWindowMessage = (event: MessageEvent<FromEmbeddedViewerMessage>) => {
      if (event.source !== frameRef.current?.contentWindow || event.origin !== location.origin) return;
      handleMessage(event.data);
    };
    window.addEventListener("message", handleWindowMessage);
    return () => window.removeEventListener("message", handleWindowMessage);
  }, [frameRef]);

  /** Stops the playback in the frame as the room is left. */
  const pauseWhenLeaving = useEffectEvent(() => sendToEmbeddedViewer({ type: "pause" }));
  // Syncs the playback inside the frame with the room being open: it must not play on while the room goes away. A
  // layout effect, because its cleanup still finds the frame's window; later the `<iframe>` is detached.
  useLayoutEffect(() => () => pauseWhenLeaving(), []);

  return { isLoaded, sendToEmbeddedViewer };
}
