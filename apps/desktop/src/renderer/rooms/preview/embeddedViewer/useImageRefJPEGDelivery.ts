/**
 * The pictures of the session transcript and the context, drawn by the room for the frame: the page inside asks for
 * each as it comes into sight (`imageRefJPEGNeeded`), since it can neither read originals nor paint PDF pages.
 */
import type { SessionPreview } from "../../../../shared/api.ts";
import { renderImageRefJPEG, useMediaAddress, usePDFPagePainter } from "../../../platform/index.ts";
import type { SendToEmbeddedViewer } from "./useFrameMessages.ts";

/**
 * How wide a picture of the session transcript is drawn at most, in px: the column of the session transcript at its
 * widest (36 % of a 2560 px window) on a screen with two device pixels per px, rounded up. The lightbox of the viewer
 * enlarges the same picture.
 */
const IMAGE_REF_JPEG_MAX_WIDTH_PX = 2000;

/**
 * Draws a picture from its original and sends it to the frame; `null` in its place when it cannot be drawn.
 *
 * @returns The function that delivers picture `imageRefIndex` of a preview (`SessionPreview.imageRefs`).
 *   With `reloadSignal` the document that asked goes away (`FrameContent.getReloadSignal`): nothing is sent then, since
 *   in the next document the same index can mean another picture.
 */
export function useImageRefJPEGDelivery(
  sendToEmbeddedViewer: SendToEmbeddedViewer,
): (sessionPreview: SessionPreview, imageRefIndex: number, reloadSignal: AbortSignal) => Promise<void> {
  const getMediaAddress = useMediaAddress();
  const paintPDFPage = usePDFPagePainter();
  return async (sessionPreview, imageRefIndex, reloadSignal) => {
    const imageRef = sessionPreview.imageRefs[imageRefIndex];
    if (!imageRef) return;
    // `null`: the frame shows its placeholder (“Bild lässt sich hier nicht zeigen”); the cause is the file's, not the
    // room's.
    const jpegBytes = await renderImageRefJPEG(imageRef, {
      isPDF: imageRef.isPDF,
      mediaAddress: getMediaAddress(imageRef.sourceId),
      paintPDFPage,
      maxWidthPx: IMAGE_REF_JPEG_MAX_WIDTH_PX,
      signal: reloadSignal,
    }).catch(() => null);
    if (reloadSignal.aborted) return;
    if (jpegBytes)
      sendToEmbeddedViewer({ type: "imageRefJPEG", imageRefIndex, jpegBytes: jpegBytes.buffer }, [jpegBytes.buffer]);
    else sendToEmbeddedViewer({ type: "imageRefJPEG", imageRefIndex, jpegBytes: null });
  };
}
