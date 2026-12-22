/**
 * Puts the viewer's own rules (`VIEWER_CSS`, the look of the exported HTML file) into the page of the embedded
 * viewer, below the app's look (`embeddedViewer.css`).
 */
import { VIEWER_CSS } from "@feldspur/media/viewer-style";

/**
 * Adds the viewer's rules to the document, in the cascade layer `viewer`. Rules outside a layer win over layered ones
 * whatever their specificity, so `embeddedViewer.css` can restyle any part of the skeleton with a plain selector.
 * (`!important` runs the other way round: an `!important` of the viewer wins over one of the app.)
 */
export function addViewerStyle(): void {
  const style = document.createElement("style");
  style.dataset.viewerStyle = "";
  style.textContent = `@layer viewer {\n${VIEWER_CSS}\n}`;
  document.head.prepend(style);
}
