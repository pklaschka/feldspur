/**
 * The pictures of the session transcript and the context, drawn by the room for the frame: the page inside asks for
 * each as it comes into sight (`imageRefJPEGNeeded`), since it can neither read originals nor paint PDF pages.
 */
import { createBugError } from "@feldspur/core/errors";
import { toMilliseconds } from "@feldspur/core/time";
import { useRef } from "react";
import type { SessionPreview } from "../../../../shared/api.ts";
import { renderImageRefJPEG, useMediaAddress, usePDFPagePainter, usePlatform } from "../../../platform/index.ts";
import type { EmbeddedViewerToRoomMessage } from "./messages.ts";
import type { SendToEmbeddedViewer } from "./useFrameMessages.ts";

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

/** How long to wait after each failed attempt before the next one; after the last the picture is given up. */
const RETRY_DELAY_DURATIONS_MS = [toMilliseconds({ seconds: 1 }), toMilliseconds({ seconds: 4 })];
const ATTEMPT_LIMIT_COUNT = RETRY_DELAY_DURATIONS_MS.length + 1;

/** Waits; rejects with the signal's reason if that comes first. */
const wait = (durationMs: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    const stopWaiting = () => {
      clearTimeout(waitTimer);
      reject(signal.reason);
    };
    const waitTimer = setTimeout(() => {
      signal.removeEventListener("abort", stopWaiting);
      resolve();
    }, durationMs);
    signal.addEventListener("abort", stopWaiting, { once: true });
  });

/** Waits until the window can be seen; rejects with the signal's reason if that comes first. */
const waitUntilWindowIsVisible = (signal: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    if (document.visibilityState === "visible") return resolve();
    document.addEventListener("visibilitychange", () => resolve(), { once: true, signal });
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  });

/**
 * Tries to draw a picture until it succeeds, a few times at most.
 *
 * @param noteFailure Told of every failed attempt, counted from 1.
 * @returns The picture; `null` when every attempt failed.
 * @throws The signal's reason, once it is aborted.
 */
async function drawWithRetries(
  drawPicture: () => Promise<Uint8Array<ArrayBuffer>>,
  noteFailure: (attemptNumber: number, error: unknown) => void,
  signal: AbortSignal,
): Promise<Uint8Array<ArrayBuffer> | null> {
  for (let attemptNumber = 1; ;) {
    try {
      return await drawPicture();
    } catch (error) {
      signal.throwIfAborted();
      if (document.visibilityState === "hidden") {
        // pdf.js draws only while the window can be seen: the time ran out for that, not for the picture.
        await waitUntilWindowIsVisible(signal);
        continue;
      }
      noteFailure(attemptNumber, error);
      const retryDelayDurationMs = RETRY_DELAY_DURATIONS_MS[attemptNumber - 1];
      if (retryDelayDurationMs === undefined) return null;
      await wait(retryDelayDurationMs, signal);
      attemptNumber++;
    }
  }
}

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

/** The pictures for the frame: drawn when its page asks for them, given up when it no longer needs them. */
export function useImageRefJPEGDelivery(sendToEmbeddedViewer: SendToEmbeddedViewer): ImageRefJPEGDelivery {
  const platform = usePlatform();
  const getMediaAddress = useMediaAddress();
  const paintPDFPage = usePDFPagePainter();
  /** What ends each delivery under way, by `imageRefIndex`. */
  const deliveryControllers = useRef(new Map<number, AbortController>());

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

    deliveryControllers.current.get(imageRefIndex)?.abort();
    const deliveryController = new AbortController();
    deliveryControllers.current.set(imageRefIndex, deliveryController);
    const signal = AbortSignal.any([reloadSignal, deliveryController.signal]);
    const drawPicture = () =>
      renderImageRefJPEG(imageRef, {
        isPDF: imageRef.isPDF,
        mediaAddress: getMediaAddress(imageRef.sourceId),
        paintPDFPage,
        maxWidthPx: IMAGE_REF_JPEG_MAX_WIDTH_PX,
        signal,
        timeLimitDurationMs: DRAWING_TIME_LIMIT_DURATION_MS,
      });
    // `null`, or aborted: nothing to show. Which of the two, the signal says.
    const jpegBytes = await drawWithRetries(drawPicture, noteFailure, signal).catch(() => null);
    if (signal.aborted) return;
    deliveryControllers.current.delete(imageRefIndex);
    // `null`: the frame shows its placeholder (“Bild lässt sich hier nicht zeigen”).
    if (jpegBytes)
      sendToEmbeddedViewer({ type: "imageRefJPEG", imageRefIndex, jpegBytes: jpegBytes.buffer }, [jpegBytes.buffer]);
    else sendToEmbeddedViewer({ type: "imageRefJPEG", imageRefIndex, jpegBytes: null });
  };

  return {
    deliverImageRefJPEG,
    stopImageRefJPEGDelivery: (imageRefIndex) => deliveryControllers.current.get(imageRefIndex)?.abort(),
  };
}
