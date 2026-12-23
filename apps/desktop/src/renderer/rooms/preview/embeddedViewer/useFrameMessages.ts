/**
 * Sending to and hearing from the page inside the `<iframe>` of the room “Vorschau” (`messages.ts`): only the frame's
 * own window is addressed, and only what it sends from the app's origin counts.
 */
import { useEffect, useEffectEvent, useLayoutEffect, type RefObject } from "react";
import {
  getMessageTargetOrigin,
  isMessageFromOwnOrigin,
  type EmbeddedViewerToRoomMessage,
  type RoomToEmbeddedViewerMessage,
} from "./messages.ts";

/** Sends a message to the frame; lost while the frame is not there. */
export type SendToEmbeddedViewer = (message: RoomToEmbeddedViewerMessage, transfer?: Transferable[]) => void;

/** The way to the page inside the frame. */
export const createSendToEmbeddedViewer =
  (frameRef: RefObject<HTMLIFrameElement | null>): SendToEmbeddedViewer =>
  (message, transfer = []) =>
    frameRef.current?.contentWindow?.postMessage(message, getMessageTargetOrigin(), transfer);

/** Hands every message of the frame to `handleMessage` while the room is open, and pauses the frame as it is left. */
export function useFrameMessages(
  frameRef: RefObject<HTMLIFrameElement | null>,
  handleMessage: (message: EmbeddedViewerToRoomMessage) => void,
): void {
  /** The newest `handleMessage`: it is another function with every render. */
  const handleNewestMessage = useEffectEvent(handleMessage);
  // Syncs a listener on the app's window with the frame being there: messages of the frame arrive at the window of
  // the app.
  useEffect(() => {
    const handleWindowMessage = (event: MessageEvent<EmbeddedViewerToRoomMessage>) => {
      if (event.source !== frameRef.current?.contentWindow || !isMessageFromOwnOrigin(event)) return;
      handleNewestMessage(event.data);
    };
    window.addEventListener("message", handleWindowMessage);
    return () => window.removeEventListener("message", handleWindowMessage);
  }, [frameRef]);

  /** Stops the playback in the frame as the room is left. */
  const pauseWhenLeaving = useEffectEvent(() => createSendToEmbeddedViewer(frameRef)({ type: "pause" }));
  // Syncs the playback inside the frame with the room being open: it must not play on while the room goes away. A
  // layout effect, because its cleanup still finds the frame's window; later the `<iframe>` is detached.
  useLayoutEffect(() => () => pauseWhenLeaving(), []);
}
