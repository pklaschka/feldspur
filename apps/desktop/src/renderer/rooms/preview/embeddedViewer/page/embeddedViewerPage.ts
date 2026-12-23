/**
 * The page inside the frame of the room “Vorschau” (entry of `embedded-viewer.html`): shows the viewer itself, with
 * the skeleton and script of the exported HTML file, and plays the originals with it.
 *
 * Flow: the page reports `ready`, gets the session's preview with `load`, puts the skeleton into its document, builds
 * the playback from the originals (`montagePreviewPlayer.ts`) and then starts the same `runViewer` as the exported HTML
 * file. For new content the room reloads the frame, because `runViewer` attaches to its document once. The page has
 * no bridge to the main process; everything goes through the room as a message (`../messages.ts`).
 *
 * Fonts and tokens come with the page itself (`embedded-viewer.css` beside `embedded-viewer.html`); the look of the
 * viewer in the app is `embeddedViewer.css` here, over the viewer's own rules (`viewerStyle.ts`).
 */
import "./embeddedViewer.css";
import { attachTooltips } from "@feldspur/media/viewer-tooltips";
import {
  getMessageTargetOrigin,
  isMessageFromOwnOrigin,
  type EmbeddedViewerToRoomMessage,
  type RoomToEmbeddedViewerMessage,
} from "../messages.ts";
import { forwardKeysToApp, leaveFullscreenOnEscape } from "./keyForwarding.ts";
import { loadEmbeddedViewer, type LoadedEmbeddedViewer } from "./loadEmbeddedViewer.ts";

const sendToRoom = (message: EmbeddedViewerToRoomMessage) =>
  window.parent.postMessage(message, getMessageTargetOrigin());

/** The viewer once `load` arrived; `null` before. A document takes one `load`. */
let loadedEmbeddedViewer: LoadedEmbeddedViewer | null = null;
/** Whether the column “Kontext” shall be open, said by the room before the viewer stood; `null`: not said. */
let isContextWanted: boolean | null = null;

/** Does what a message of the room asks for. */
function handleRoomMessage(message: RoomToEmbeddedViewerMessage): void {
  if (message.type === "load") {
    if (loadedEmbeddedViewer) return;
    loadedEmbeddedViewer = loadEmbeddedViewer(window, message, sendToRoom);
    if (isContextWanted !== null) loadedEmbeddedViewer.showContext(isContextWanted);
  } else if (message.type === "showContext") {
    isContextWanted = message.isShowing;
    loadedEmbeddedViewer?.showContext(message.isShowing);
  } else if (message.type === "pause") loadedEmbeddedViewer?.pause();
  else if (message.type === "runAction") loadedEmbeddedViewer?.runAction(message.action, message.deviceTrackIndex);
  else if (message.type === "seek")
    loadedEmbeddedViewer?.seekToPosition(message.positionSeconds, message.sessionTranscriptEntryIndex);
  else if (message.type === "setTooltips") loadedEmbeddedViewer?.setTooltips(message.tooltipByViewerAction);
  else if (message.type === "imageRefJPEG")
    loadedEmbeddedViewer?.showImageRefJPEG(message.imageRefIndex, message.jpegBytes);
}

// First of all: a key the app takes closes an open tooltip too.
attachTooltips();
// Before the viewer's script attaches its own listeners: the app is asked first about every key.
forwardKeysToApp(window, window.parent as Window & typeof globalThis);
leaveFullscreenOnEscape(window);
window.addEventListener("message", (event: MessageEvent<RoomToEmbeddedViewerMessage>) => {
  if (event.source !== window.parent || !isMessageFromOwnOrigin(event)) return;
  handleRoomMessage(event.data);
});
// The room is left, or the frame starts anew: without this every visit's videos would stay in memory for a while.
window.addEventListener("pagehide", () => loadedEmbeddedViewer?.release());
sendToRoom({ type: "ready" });
