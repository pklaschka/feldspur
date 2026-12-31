/**
 * The connection between the room “Vorschau” and the embedded viewer in its `<iframe>`: hands it the session's preview
 * (`useFrameContent.ts`), remembers what is seen, delivers pictures (`useImageRefJPEGDelivery.ts`), and leads out of
 * the room where a line asks for it. Everything goes as messages (`messages.ts`, `useFrameMessages.ts`); the frame has
 * no bridge.
 */
import { SECOND_DURATION_MS, type PlainDateTimeMs } from "@feldspur/core/time";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useEffectEvent, type RefObject } from "react";
import type { SessionPreview, SessionView } from "../../../../shared/api/index.ts";
import { HELP_COMMANDS, runCommand } from "../../../commands/index.ts";
import { playback, setLastViewedInPreviewPlainDateTimeMs } from "../../../platform/index.ts";
import { showToast } from "../../../ui/index.ts";
import { getDeviceClockSyncAddress, getEditAddress, getMaterialRoomAddress } from "../editAddress.ts";
import { getMontageMsAtPlainDateTimeMs } from "../montagePosition.ts";
import {
  findSessionTranscriptEntryIndexAt,
  getViewAtPlainDateTimeMs,
  toRememberedPreviewView,
} from "../rememberedPreviewView.ts";
import { preview } from "../store.ts";
import { useLeaveToEditFunction } from "../useLeaveToEditFunction.ts";
import type { EmbeddedViewerToRoomMessage, LoadEmbeddedViewerMessage } from "./messages.ts";
import { useFrameContent, type FrameContent } from "./useFrameContent.ts";
import { createSendToEmbeddedViewer, useFrameMessages, type SendToEmbeddedViewer } from "./useFrameMessages.ts";
import { useImageRefJPEGDelivery } from "./useImageRefJPEGDelivery.ts";

/** What the room gives the connection. */
export interface EmbeddedViewerConnectionInput {
  frameRef: RefObject<HTMLIFrameElement | null>;
  sessionView: SessionView;
  /** The preview to show; `null` while there is nothing the viewer could show (the frame then waits, empty). */
  sessionPreview: SessionPreview | null;
  /**
   * The session time the address names (`?plainDateTimeMs=`): the room opens there, and goes there when the address
   * names one while it is open. `undefined`: the address names none, the remembered view counts.
   */
  arrivalPlainDateTimeMs: PlainDateTimeMs | undefined;
  /** Tooltips of the frame's controls that are commands of the app, by action. */
  tooltipByViewerAction: LoadEmbeddedViewerMessage["tooltipByViewerAction"];
}

/** What the connection gives the room. */
export interface EmbeddedViewerConnection {
  /** Whether the frame has taken in the preview and shows it (it reported its view at least once since `load`). */
  isLoaded: boolean;
  sendToEmbeddedViewer: SendToEmbeddedViewer;
}

/**
 * Keeps the embedded viewer in step with the room: gives the frame its content, goes where the address leads,
 * remembers what the frame reports as seen, answers its requests for pictures, and follows the pencil, “Uhr
 * abgleichen”, “Im Material zeigen” and “Alle Tasten” out of the frame. Call it once, beside the `<iframe>`.
 */
export function useEmbeddedViewerConnection(input: EmbeddedViewerConnectionInput): EmbeddedViewerConnection {
  const sessionId = input.sessionView.session.id;
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const leaveToEdit = useLeaveToEditFunction();
  const sendToEmbeddedViewer = createSendToEmbeddedViewer(input.frameRef);
  const { isLoaded, getShownSessionPreview, getReloadSignal, loadIntoReadyFrame, markAsLoaded } = useFrameContent(
    input,
    sendToEmbeddedViewer,
  );
  useArrival(input.arrivalPlainDateTimeMs, getShownSessionPreview, sendToEmbeddedViewer);
  const { deliverImageRefJPEG, stopImageRefJPEGDelivery } = useImageRefJPEGDelivery(sendToEmbeddedViewer);

  useFrameMessages(input.frameRef, (message) => {
    if (message.type === "ready") return loadIntoReadyFrame();
    if (message.type === "contextShown")
      return preview.send({ type: message.isShowing ? "showContext" : "hideContext" });
    if (message.type === "playbackSettingsChanged")
      return preview.send({ type: "rememberPlaybackSettings", viewerPlaybackSettings: message.playbackSettings });
    if (message.type === "messageShown") return void showToast({ tone: "info", text: message.text });
    if (message.type === "missingOriginalsRequested") return void navigate(getMaterialRoomAddress(sessionId));
    if (message.type === "keySheetRequested") return runCommand(HELP_COMMANDS.keys);
    // What follows is about the preview the frame shows; without one it is a late word of the document before.
    const shownSessionPreview = getShownSessionPreview();
    if (!shownSessionPreview) return;
    if (message.type === "viewChanged") {
      markAsLoaded();
      // The room “Ausgabe” cites the moment looked at last.
      const seenPlainDateTimeMs = recordViewerState(shownSessionPreview, message);
      if (seenPlainDateTimeMs !== null)
        setLastViewedInPreviewPlainDateTimeMs(queryClient, sessionId, seenPlainDateTimeMs);
    } else if (message.type === "imageRefJPEGNeeded")
      void deliverImageRefJPEG(shownSessionPreview, message, getReloadSignal());
    else if (message.type === "imageRefJPEGNoLongerNeeded") stopImageRefJPEGDelivery(message.imageRefIndex);
    else if (message.type === "editRequested") {
      const origin = shownSessionPreview.sessionTranscriptEntryOrigins[message.sessionTranscriptEntryIndex];
      if (origin) leaveToEdit(getEditAddress(sessionId, origin));
    } else if (message.type === "deviceClockSyncRequested") {
      const origin = shownSessionPreview.sessionTranscriptEntryOrigins[message.sessionTranscriptEntryIndex];
      if (origin && origin.kind !== "episode" && origin.kind !== "diary")
        leaveToEdit(getDeviceClockSyncAddress(sessionId, origin.id));
    }
  });

  return { isLoaded, sendToEmbeddedViewer };
}

/**
 * Shows the session time the address names (`?plainDateTimeMs=`), in the frame and as the remembered view; also when
 * the same address is opened again.
 */
function useArrival(
  arrivalPlainDateTimeMs: PlainDateTimeMs | undefined,
  getShownSessionPreview: FrameContent["getShownSessionPreview"],
  sendToEmbeddedViewer: SendToEmbeddedViewer,
): void {
  const arrivalKey = useLocation({ select: (location) => location.state.__TSR_key ?? location.state.key ?? "" });
  /**
   * Makes the session time the address names the place to show: remembered for `load`, and sought in a frame that
   * already shows the preview.
   */
  const showArrival = useEffectEvent((plainDateTimeMs: PlainDateTimeMs) => {
    const seenPreviewView = preview.get().rememberedPreviewView;
    preview.send({
      type: "rememberView",
      rememberedPreviewView: getViewAtPlainDateTimeMs(plainDateTimeMs, seenPreviewView),
    });
    // Leaving through the pencil writes the place that is seen into the address: the frame stands there already, and
    // going there by the time alone would make another line that begins at the same time the current one.
    const isSeenAlready = seenPreviewView?.positionPlainDateTimeMs === plainDateTimeMs && seenPreviewView.isFollowing;
    const shownSessionPreview = getShownSessionPreview();
    if (!shownSessionPreview || isSeenAlready) return;
    const montageMs = getMontageMsAtPlainDateTimeMs(shownSessionPreview.montagePreview, plainDateTimeMs);
    sendToEmbeddedViewer({
      type: "seek",
      positionSeconds: montageMs / SECOND_DURATION_MS,
      sessionTranscriptEntryIndex: findSessionTranscriptEntryIndexAt(shownSessionPreview, plainDateTimeMs),
    });
  });
  // Syncs the place shown in the frame with the jump target in the address: the frame is outside React, and the
  // address is the source of the place only at the moment someone is led there, so an effect follows it.
  // `arrivalKey` runs it again for a navigation to the same address (the same search hit chosen twice).
  useEffect(() => {
    if (arrivalPlainDateTimeMs !== undefined) showArrival(arrivalPlainDateTimeMs);
  }, [arrivalPlainDateTimeMs, arrivalKey]);
}

/**
 * Remembers what the frame reports as seen, and moves the playback all rooms share.
 *
 * @returns The session time of the place seen; `null` for a montage without shots.
 */
function recordViewerState(
  shownSessionPreview: SessionPreview,
  message: Extract<EmbeddedViewerToRoomMessage, { type: "viewChanged" }>,
): PlainDateTimeMs | null {
  const rememberedPreviewView = toRememberedPreviewView(shownSessionPreview, message.viewerViewState);
  if (!rememberedPreviewView) return null;
  preview.send({ type: "rememberView", rememberedPreviewView });
  // Only the position: the time axis must not start playing after a change of room.
  playback.tick(rememberedPreviewView.positionPlainDateTimeMs);
  return rememberedPreviewView.positionPlainDateTimeMs;
}
