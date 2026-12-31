/**
 * The overlays of the montage video as pictures: during an export the main process asks for them in chunks
 * (`apps/desktop/src/main/export/export-renderer-bridge.ts`), and FFmpeg lays them over the videos.
 */
import type { OverlayFrame, OverlayHeader } from "@feldspur/media";
import { getMontageLayout, type MontageFormat } from "@feldspur/media/layout";
import { createMontageOverlayPainter } from "./montageOverlay.ts";
import { getOverlayStyle } from "./overlayStyle.ts";

/**
 * Draws the overlays of the montage video (`createMontageOverlayPainter`), each as a PNG of the size of the montage
 * frame, transparent where the videos show.
 *
 * @param overlayFrames The moments, one per second of the montage.
 * @returns One PNG per moment, in the same order.
 */
export async function renderMontageOverlayPNGs(
  overlayHeader: OverlayHeader,
  overlayFrames: readonly OverlayFrame[],
  montageFormat: MontageFormat,
): Promise<Uint8Array[]> {
  await loadOverlayFont(overlayHeader, overlayFrames);
  const montageLayout = getMontageLayout(montageFormat);
  // One canvas for all: each picture is encoded before the next is drawn.
  const canvas = new OffscreenCanvas(montageLayout.width, montageLayout.height);
  const paintMontageOverlay = createMontageOverlayPainter(canvas.getContext("2d")!, overlayHeader, montageLayout);
  const overlayPNGs: Uint8Array[] = [];
  for (const overlayFrame of overlayFrames) {
    paintMontageOverlay(overlayFrame);
    const pngBlob = await canvas.convertToBlob({ type: "image/png" });
    overlayPNGs.push(new Uint8Array(await pngBlob.arrayBuffer()));
  }
  return overlayPNGs;
}

/**
 * Loads the app's typeface for every character the overlays write: a canvas does not wait for a font, and each script
 * (Latin, Greek, Cyrillic) is a file of its own that is loaded only once one of its characters is asked for.
 */
async function loadOverlayFont(overlayHeader: OverlayHeader, overlayFrames: readonly OverlayFrame[]): Promise<void> {
  const allTexts = JSON.stringify([overlayHeader, overlayFrames]);
  // The font belongs to the app. Should it be gone nevertheless, the overlays in the system's typeface are worth more
  // than an export that stops.
  await document.fonts.load(`16px ${getOverlayStyle().fontFamily}`, allTexts).catch(() => {});
}
