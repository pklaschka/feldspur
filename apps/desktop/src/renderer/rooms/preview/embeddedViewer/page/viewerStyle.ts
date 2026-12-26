/**
 * Puts the viewer's look (`VIEWER_CSS`, the same rules the exported HTML file carries) into the page of the embedded
 * viewer. The tokens these rules name come with the page itself (`renderer/embedded-viewer.css`).
 */
import { VIEWER_CSS } from "@feldspur/media/viewer-style";

/** Adds the viewer's rules to the document. They stand in cascade layers, so the tokens of the page win over them. */
export function addViewerStyle(frameDocument: Document): void {
  const style = frameDocument.createElement("style");
  style.dataset.viewerStyle = "";
  style.textContent = VIEWER_CSS;
  frameDocument.head.prepend(style);
}
