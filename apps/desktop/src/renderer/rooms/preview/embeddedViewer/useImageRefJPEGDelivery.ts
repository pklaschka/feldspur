/**
 * The pictures of the session transcript and the context, drawn by the room for the frame: the page inside asks for
 * each as it comes into sight (`imageRefJPEGNeeded`), since it can neither read originals nor paint PDF pages.
 *
 * Each picture is a query of TanStack Query while it is drawn. Query tries again after a failure, waits with that while
 * the window is hidden (pdf.js draws only in a window that can be seen), and gives up a picture whose query is removed.
 */
import { createBugError } from "@feldspur/core/errors";
import { toMilliseconds } from "@feldspur/core/time";
import { CancelledError, useQueryClient } from "@tanstack/react-query";
import type { SessionPreview } from "../../../../shared/api/index.ts";
import { renderImageRefJPEG, useMediaAddress, usePDFPagePainter, usePlatform } from "../../../platform/index.ts";
import type { EmbeddedViewerToRoomMessage } from "./messages.ts";
import type { SendToEmbeddedViewer } from "./useFrameMessages.ts";

/** Delivers pictures to the frame, one call per message of its page. */
interface ImageRefJPEGDelivery {
  /**
   * Draws the picture the page asks for from its original and sends it to the frame; after a few failed attempts `null`
   * in its place. Every failure goes into the work log. A delivery of the same picture under way is given up for this.
   *
   * @param reloadSignal Aborted when the document that asked goes away (`FrameContent.getReloadSignal`): nothing is
   *   sent then, since in the next document the same index can mean another picture.
   */
  deliverImageRefJPEG: (
    sessionPreview: SessionPreview,
    request: Extract<EmbeddedViewerToRoomMessage, { type: "imageRefJPEGNeeded" }>,
    reloadSignal: AbortSignal,
  ) => Promise<void>;
  /** Gives up a picture that is no longer needed, whether it still waits for its turn or is being drawn. */
  stopImageRefJPEGDelivery: (imageRefIndex: number) => void;
}

/**
 * How wide a picture of the session transcript is drawn at most, in px: the column of the session transcript at its
 * widest (36 % of a 2560 px window) on a screen with two device pixels per px, rounded up. The lightbox of the viewer
 * enlarges the same picture.
 */
const IMAGE_REF_JPEG_MAX_WIDTH_PX = 2000;

/**
 * How long drawing one picture may take. Measured: 0.3 s for a photo of 12 megapixels, up to 4 s while an export
 * keeps the whole machine busy.
 */
const DRAWING_TIME_LIMIT_DURATION_MS = toMilliseconds({ seconds: 30 });

/** So often a picture is tried in all; then it is given up. */
const ATTEMPT_LIMIT_COUNT = 3;

/** The pictures for the frame: drawn when its page asks for them, given up when it no longer needs them. */
export function useImageRefJPEGDelivery(sendToEmbeddedViewer: SendToEmbeddedViewer): ImageRefJPEGDelivery {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const getMediaAddress = useMediaAddress();
  const paintPDFPage = usePDFPagePainter();

  const stopImageRefJPEGDelivery = (imageRefIndex: number) =>
    queryClient.removeQueries({ queryKey: getImageRefJPEGQueryKey(imageRefIndex) });

  const deliverImageRefJPEG: ImageRefJPEGDelivery["deliverImageRefJPEG"] = async (
    sessionPreview,
    { imageRefIndex, isOverdue },
    reloadSignal,
  ) => {
    const imageRef = sessionPreview.imageRefs[imageRefIndex];
    if (!imageRef) return;
    /** Notes a failure in the work log; that this fails too must not cost the picture. */
    const noteFailure = (attemptNumber: number, error: unknown) =>
      void platform
        .logImageRefJPEGFailure({
          sourceId: imageRef.sourceId,
          attemptNumber,
          attemptLimitCount: ATTEMPT_LIMIT_COUNT,
          causeText: String(error),
        })
        .catch(() => undefined);
    if (isOverdue) noteFailure(1, createBugError("rooms/preview", "asked for and never delivered; starting over"));

    // Also drops a finished picture: its bytes were handed over to the frame and are gone here.
    stopImageRefJPEGDelivery(imageRefIndex);
    reloadSignal.addEventListener("abort", () => stopImageRefJPEGDelivery(imageRefIndex), { once: true });
    const pictureQuery = queryClient.fetchQuery({
      queryKey: getImageRefJPEGQueryKey(imageRefIndex),
      queryFn: ({ signal: abortSignal }) =>
        renderImageRefJPEG(imageRef, {
          isPDF: imageRef.isPDF,
          mediaAddress: getMediaAddress(imageRef.sourceId),
          paintPDFPage,
          maxWidthPx: IMAGE_REF_JPEG_MAX_WIDTH_PX,
          abortSignal,
          timeLimitDurationMs: DRAWING_TIME_LIMIT_DURATION_MS,
        }),
      // Query asks this after every failed attempt, also the last, but not once the picture is given up.
      retry: (earlierFailureCount, error) => {
        const attemptNumber = earlierFailureCount + 1;
        noteFailure(attemptNumber, error);
        return attemptNumber < ATTEMPT_LIMIT_COUNT;
      },
      // The originals are stored on this computer: being offline must not keep a picture waiting.
      networkMode: "always",
      gcTime: 0,
    });
    await pictureQuery.then(
      ({ buffer }) => sendToEmbeddedViewer({ type: "imageRefJPEG", imageRefIndex, jpegBytes: buffer }, [buffer]),
      (error: unknown) => {
        // Given up because it is no longer needed; otherwise the frame shows its placeholder (“Bild lässt sich hier
        // nicht zeigen”).
        if (error instanceof CancelledError) return;
        sendToEmbeddedViewer({ type: "imageRefJPEG", imageRefIndex, jpegBytes: null });
      },
    );
  };

  return { deliverImageRefJPEG, stopImageRefJPEGDelivery };
}

function getImageRefJPEGQueryKey(imageRefIndex: number) {
  return ["imageRefJPEG", imageRefIndex] as const;
}
