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
 * viewer is the one of the exported HTML file, from the media package (`viewerStyle.ts`).
 */
import { attachTooltips } from "@feldspur/media/viewer-tooltips";
import {
  getMessageTargetOrigin,
  isMessageFromOwnOrigin,
  type EmbeddedViewerToRoomMessage,
  type RoomToEmbeddedViewerMessage,
} from "../messages.ts";
import { forwardKeysToApp, leaveFullscreenOnEscape } from "./keyForwarding.ts";
import { loadEmbeddedViewer, type LoadedEmbeddedViewer } from "./loadEmbeddedViewer.ts";

/** The viewer once `load` arrived; `null` before. A document takes one `load`. */
let loadedEmbeddedViewer: LoadedEmbeddedViewer | null = null;
/** Whether the column “Kontext” should be open, as the room said before the viewer was ready; `null`: not said. */
let isContextWanted: boolean | null = null;

// First of all: a key the app takes closes an open tooltip too.
attachTooltips();
// Before the viewer's script attaches its own listeners: the app is asked first about every key.
forwardKeysToApp(window, window.parent as Window & typeof globalThis);
leaveFullscreenOnEscape(window);
window.addEventListener("message", (event: MessageEvent<RoomToEmbeddedViewerMessage>) => {
  if (event.source !== window.parent || !isMessageFromOwnOrigin(event)) return;
  handleRoomMessage(event.data);
});
// The room is left, or the frame is reloaded: the playback ends here. Without this every visit's videos would also stay
// in memory for a while.
window.addEventListener("pagehide", () => loadedEmbeddedViewer?.release());
sendToRoom({ type: "ready" });

/** Does what a message of the room asks for. */
function handleRoomMessage(message: RoomToEmbeddedViewerMessage): void {
  if (message.type === "load") {
    if (loadedEmbeddedViewer) return;
    loadedEmbeddedViewer = loadEmbeddedViewer(window, message, sendToRoom);
    if (isContextWanted !== null) loadedEmbeddedViewer.showContext(isContextWanted);
  } else if (message.type === "showContext") {
    isContextWanted = message.isShowing;
    loadedEmbeddedViewer?.showContext(message.isShowing);
  } else if (message.type === "runAction") loadedEmbeddedViewer?.runAction(message.action, message.deviceTrackIndex);
  else if (message.type === "seek")
    loadedEmbeddedViewer?.seekToPosition(message.positionSeconds, message.sessionTranscriptEntryIndex);
  else if (message.type === "setTooltips") loadedEmbeddedViewer?.setTooltips(message.tooltipByViewerAction);
  else if (message.type === "imageRefJPEG")
    loadedEmbeddedViewer?.showImageRefJPEG(message.imageRefIndex, message.jpegBytes);
}

function sendToRoom(message: EmbeddedViewerToRoomMessage) {
  return window.parent.postMessage(message, getMessageTargetOrigin());
}
