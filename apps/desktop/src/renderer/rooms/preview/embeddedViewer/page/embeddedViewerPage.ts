/**
 * The page inside the frame of the room “Vorschau” (entry of `embedded-viewer.html`): shows the viewer itself, with
 * the skeleton and script of the exported HTML file.
 *
 * Flow: the page reports `ready`, gets the session's preview with `load`, puts the skeleton into its document and
 * reports its view (`viewChanged`). For new content the room reloads the frame. The page has no bridge to the main
 * process; everything goes through the room as a message (`../messages.ts`).
 */
import "@fontsource-variable/source-sans-3";
import "@fontsource-variable/source-sans-3/wght-italic.css";
import "@fontsource-variable/source-serif-4/opsz.css";
import "@fontsource-variable/source-serif-4/opsz-italic.css";
import "../../../../styles/tokens.css";
import "./embeddedViewer.css";
import {
  getMessageTargetOrigin,
  isMessageFromOwnOrigin,
  type FromEmbeddedViewerMessage,
  type LoadEmbeddedViewerMessage,
  type ToEmbeddedViewerMessage,
} from "../messages.ts";
import { addViewerStyle } from "./viewerStyle.ts";

const sendToRoom = (message: FromEmbeddedViewerMessage) => window.parent.postMessage(message, getMessageTargetOrigin());

let isLoaded = false;

/** Builds the page from the preview and reports what it shows. */
function load(message: LoadEmbeddedViewerMessage): void {
  isLoaded = true;
  addViewerStyle();
  // The skeleton comes finished from the main process (`getViewerParts`); every text in it is escaped there.
  document.body.innerHTML = message.sessionPreview.bodyHtml;
  sendToRoom({
    type: "viewChanged",
    viewerViewState: message.viewerViewState ?? { positionSeconds: 0, isFollowing: true, topLine: null },
    isPlaying: false,
  });
}

window.addEventListener("message", (event: MessageEvent<ToEmbeddedViewerMessage>) => {
  if (event.source !== window.parent || !isMessageFromOwnOrigin(event)) return;
  if (event.data.type === "load" && !isLoaded) load(event.data);
});

sendToRoom({ type: "ready" });
