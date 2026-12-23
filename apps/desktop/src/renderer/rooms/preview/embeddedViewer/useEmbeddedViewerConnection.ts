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
import { getEmbeddedViewerSources, getLoadKey } from "../embeddedViewerLoad.ts";
import { getViewAtPlainDateTimeMs, toRememberedPreviewView, toViewerViewState } from "../rememberedPreviewView.ts";
import { preview } from "../store.ts";
import { useLeaveToEditFunction } from "../useLeaveToEditFunction.ts";
import {
  getMessageTargetOrigin,
  isMessageFromOwnOrigin,
  type EmbeddedViewerActionName,
  type EmbeddedViewerToRoomMessage,
  type RoomToEmbeddedViewerMessage,
} from "./messages.ts";

/**
 * How wide a picture of the session transcript is drawn at most, in px: the column of the session transcript at its
 * widest (36 % of a 2560 px window) on a screen with two device pixels per px, rounded up. The lightbox of the viewer
 * enlarges the same picture.
 */
const IMAGE_REF_JPEG_MAX_WIDTH_PX = 2000;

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
  sendToEmbeddedViewer: (message: RoomToEmbeddedViewerMessage, transfer?: Transferable[]) => void;
}

/**
 * Keeps the embedded viewer in step with the room: loads the session's preview into the frame at the view remembered
 * for the session, reloads the frame when something it shows or plays changed (`getLoadKey`), remembers what the frame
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
  const embeddedViewerSources =
    sessionPreview && getEmbeddedViewerSources(sessionPreview.montagePreview, sessionView, getMediaAddress);
  const loadKey = sessionPreview && embeddedViewerSources && getLoadKey(sessionPreview, embeddedViewerSources);
  /** What the frame shows (`null`: nothing yet) and under which `getLoadKey`, and whether its script waits for `load`. */
  const frameState = useRef<{
    shownSessionPreview: SessionPreview | null;
    shownLoadKey: string | null;
    isWaitingForLoad: boolean;
  }>({ shownSessionPreview: null, shownLoadKey: null, isWaitingForLoad: false });
  /** Where the focus was when the last `load` asked the frame to take it; `null`: it did not ask. */
  const focusedBeforeLoad = useRef<Element | null>(null);
  /** The frame is being reloaded and held the focus (or was about to take it): the new document takes it again. */
  const isFocusKeptOverReload = useRef(false);

  const sendToEmbeddedViewer = (message: RoomToEmbeddedViewerMessage, transfer: Transferable[] = []) =>
    frameRef.current?.contentWindow?.postMessage(message, getMessageTargetOrigin(), transfer);

  /** Hands the waiting frame the preview the room has (if any), at the view remembered for the session. */
  const loadIntoFrame = () => {
    if (!sessionPreview || !embeddedViewerSources) return;
    const { rememberedPreviewView, isShowingContext, isAwayEditing, viewerListeningSettings } = preview.get();
    frameState.current = { shownSessionPreview: sessionPreview, shownLoadKey: loadKey, isWaitingForLoad: false };
    const takesFocusAtCurrentLine = isAwayEditing || isFocusKeptOverReload.current;
    isFocusKeptOverReload.current = false;
    focusedBeforeLoad.current = takesFocusAtCurrentLine ? document.activeElement : null;
    sendToEmbeddedViewer({
      type: "load",
      sessionPreview,
      viewerViewState: rememberedPreviewView && toViewerViewState(sessionPreview, rememberedPreviewView),
      takesFocusAtCurrentLine,
      listeningSettings: viewerListeningSettings,
      ...embeddedViewerSources,
      tooltipByViewerAction,
    });
    sendToEmbeddedViewer({ type: "showContext", isShowing: isShowingContext });
    if (isAwayEditing) preview.send({ type: "returnFromEditing" });
  };

  /** Starts the frame anew: its script attaches to its document once, so new content needs a new document. */
  const reloadFrame = () => {
    frameState.current = { shownSessionPreview: null, shownLoadKey: null, isWaitingForLoad: false };
    setIsLoaded(false);
    // Back from the pencil the frame shows the last answer first and is reloaded as soon as the corrected one is
    // there: without this the focus would be lost on exactly the way it is meant for.
    const { activeElement } = document;
    isFocusKeptOverReload.current = activeElement === frameRef.current || activeElement === focusedBeforeLoad.current;
    frameRef.current?.contentWindow?.location.reload();
  };

  /** Brings the frame to the preview the room has: loads it into a waiting frame, or starts a frame anew that shows another. */
  const syncFrameWithSessionPreview = useEffectEvent(() => {
    const { shownSessionPreview, shownLoadKey, isWaitingForLoad } = frameState.current;
    if (isWaitingForLoad) loadIntoFrame();
    else if (shownSessionPreview && shownLoadKey !== loadKey) reloadFrame();
  });
  // Syncs the frame's content with the preview the query delivers and with the volume and the originals of the session's
  // view: the frame is a document of its own, so what is new reaches it only by loading or reloading it. An equal key
  // leaves the frame (and its playback) alone.
  useEffect(() => syncFrameWithSessionPreview(), [loadKey]);

  /** Sends the frame the tooltips as they are now. */
  const sendTooltips = useEffectEvent(() => sendToEmbeddedViewer({ type: "setTooltips", tooltipByViewerAction }));
  const tooltipsKey = JSON.stringify(tooltipByViewerAction);
  // Syncs the tooltips in the frame with the language of the app and the keyboard layout, both of which can change (the
  // layout also arrives late) while the frame stands.
  useEffect(() => {
    if (isLoaded) sendTooltips();
  }, [isLoaded, tooltipsKey]);

  /** Makes the session time the address names the place to show: remembered for `load`, and sought in a frame that already shows the preview. */
  const showArrival = useEffectEvent((plainDateTimeMs: PlainDateTimeMs) => {
    const seenPreviewView = preview.get().rememberedPreviewView;
    preview.send({
      type: "rememberView",
      rememberedPreviewView: getViewAtPlainDateTimeMs(plainDateTimeMs, seenPreviewView),
    });
    // Leaving through the pencil writes the place that is seen into the address: the frame stands there already, and
    // going there by the time alone would make another line that begins at the same time the current one.
    const isSeenAlready = seenPreviewView?.positionPlainDateTimeMs === plainDateTimeMs && seenPreviewView.isFollowing;
    if (frameState.current.shownSessionPreview && !isSeenAlready)
      sendToEmbeddedViewer({ type: "seek", plainDateTimeMs });
  });
  // Syncs the place shown in the frame with the jump target in the address: the frame is outside React, and the
  // address is the source of the place only at the moment it names a new one, so an effect follows it.
  useEffect(() => {
    if (arrivalPlainDateTimeMs !== undefined) showArrival(arrivalPlainDateTimeMs);
  }, [arrivalPlainDateTimeMs]);

  /** Draws a picture the frame needs and sends it; `null` when it cannot be drawn. */
  const deliverImageRefJPEG = async (imageRefIndex: number) => {
    const imageRef = frameState.current.shownSessionPreview?.imageRefs[imageRefIndex];
    if (!imageRef) return;
    try {
      const jpegBytes = await renderImageRefJPEG(imageRef, {
        isPDF: imageRef.isPDF,
        mediaAddress: getMediaAddress(imageRef.sourceId),
        paintPDFPage,
        maxWidthPx: IMAGE_REF_JPEG_MAX_WIDTH_PX,
      });
      sendToEmbeddedViewer({ type: "imageRefJPEG", imageRefIndex, jpegBytes: jpegBytes.buffer }, [jpegBytes.buffer]);
    } catch {
      // The frame shows its placeholder (“Bild lässt sich hier nicht zeigen”); the cause is the file's, not the room's.
      sendToEmbeddedViewer({ type: "imageRefJPEG", imageRefIndex, jpegBytes: null });
    }
  };

  /** Takes in what the frame reports as seen: remembers it and moves the playback all rooms share. */
  const rememberView = (message: Extract<EmbeddedViewerToRoomMessage, { type: "viewChanged" }>) => {
    const shownSessionPreview = frameState.current.shownSessionPreview;
    if (!shownSessionPreview) return;
    setIsLoaded(true);
    const rememberedPreviewView = toRememberedPreviewView(shownSessionPreview, message.viewerViewState);
    if (!rememberedPreviewView) return;
    preview.send({ type: "rememberView", rememberedPreviewView });
    // Only the position: the time axis must not start playing after a change of room.
    playback.tick(rememberedPreviewView.positionPlainDateTimeMs);
  };

  /** Does what a message from the frame asks for. */
  const handleMessage = useEffectEvent((message: EmbeddedViewerToRoomMessage) => {
    const shownSessionPreview = frameState.current.shownSessionPreview;
    if (message.type === "ready") {
      frameState.current = { shownSessionPreview: null, shownLoadKey: null, isWaitingForLoad: true };
      loadIntoFrame();
    } else if (message.type === "viewChanged") rememberView(message);
    else if (message.type === "listeningChanged")
      preview.send({ type: "rememberListening", viewerListeningSettings: message.listeningSettings });
    else if (message.type === "contextShown") preview.send({ type: message.isShowing ? "showContext" : "hideContext" });
    else if (message.type === "editRequested") {
      const origin = shownSessionPreview?.sessionTranscriptEntryOrigins[message.sessionTranscriptEntryIndex];
      if (origin) leaveToEdit(getEditAddress(sessionId, origin));
    } else if (message.type === "deviceClockSyncRequested") {
      const origin = shownSessionPreview?.sessionTranscriptEntryOrigins[message.sessionTranscriptEntryIndex];
      if (origin && origin.kind !== "episode" && origin.kind !== "diary")
        leaveToEdit(getDeviceClockSyncAddress(sessionId, origin.id));
    } else if (message.type === "missingOriginalsRequested") void navigate(getMaterialRoomAddress(sessionId));
    else if (message.type === "keySheetRequested") runCommand(HELP_COMMANDS.keys);
    else if (message.type === "imageRefJPEGNeeded") void deliverImageRefJPEG(message.imageRefIndex);
    // `unplayable`: the frame says it in the picture itself; the room has nothing to add.
  });
  // Syncs a listener on the app's window with the frame being there: messages of the frame arrive at the window of
  // the app. Only what the frame's own window sends from the app's origin counts.
  useEffect(() => {
    const handleWindowMessage = (event: MessageEvent<EmbeddedViewerToRoomMessage>) => {
      if (event.source !== frameRef.current?.contentWindow || !isMessageFromOwnOrigin(event)) return;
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
