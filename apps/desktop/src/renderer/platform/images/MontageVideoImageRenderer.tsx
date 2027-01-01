import { useEffect } from "react";
import { toMilliseconds } from "@feldspur/core/time";
import type { ImageRef } from "@feldspur/media";
import { usePlatform } from "../context.tsx";
import { renderImageRefJPEG } from "./imageRefJPEG.ts";
import { useMediaAddress } from "./media.tsx";
import { usePDFPagePainter } from "./pdfPages.tsx";
import type { Platform } from "../platform.ts";

/**
 * How wide a picture for the export is drawn at most, in px: as wide as FFmpeg makes the photos and scans next to it
 * (`renderStill` in `packages/media/src/montage/stills.ts`).
 */
const EXPORT_IMAGE_MAX_WIDTH_PX = 1000;

/**
 * How long a picture for the export may take: as long as the main process waits for it
 * (`apps/desktop/src/main/export/export-renderer-bridge.ts`). Without an end, a picture that never comes back would hold its
 * turn for good, and the preview and every later export would wait for theirs.
 */
const EXPORT_IMAGE_TIME_LIMIT_DURATION_MS = toMilliseconds({ minutes: 2 });

/**
 * Draws for the export what FFmpeg cannot: the overlays of the montage video (text) and the pictures of PDF pages. It
 * shows nothing itself. While it is mounted, it answers the main process; without it, an export with a montage video
 * waits for the overlays until it gives up. Goes exactly once at the root of the app, below `PlatformProvider` and,
 * where a case replaces them, below `MediaAddressProvider` and `PDFPagePainterProvider`.
 *
 * @param props.renderMontageOverlayPNGs Draws the overlays; handed in by `shell`, because `platform` does not know the
 *   module `montage`.
 */
export function MontageVideoImageRenderer(props: {
  renderMontageOverlayPNGs: Parameters<Platform["onOverlayRequest"]>[0];
}): null {
  const { renderMontageOverlayPNGs } = props;
  const platform = usePlatform();
  const getMediaAddress = useMediaAddress();
  const paintPDFPage = usePDFPagePainter();

  // Syncs the main process with the function that draws the overlays: it asks for them during an export.
  useEffect(() => platform.onOverlayRequest(renderMontageOverlayPNGs), [platform, renderMontageOverlayPNGs]);

  // Syncs the main process with the function that draws the pictures of the session transcript FFmpeg cannot read.
  useEffect(() => {
    const renderExportImage = (imageRef: ImageRef, isPDF: boolean) =>
      renderImageRefJPEG(imageRef, {
        isPDF,
        mediaAddress: getMediaAddress(imageRef.sourceId),
        paintPDFPage,
        maxWidthPx: EXPORT_IMAGE_MAX_WIDTH_PX,
        timeLimitDurationMs: EXPORT_IMAGE_TIME_LIMIT_DURATION_MS,
        // `null`: the original is gone or damaged; the export notes it and goes on without this picture.
      }).catch(() => null);
    return platform.onImageRefJPEGRequest(renderExportImage);
  }, [platform, getMediaAddress, paintPDFPage]);

  return null;
}
