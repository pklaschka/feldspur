/**
 * The pictures of the session transcript and the context: the skeleton holds empty `<img data-img="n">`, and the page
 * asks the room for each picture as it comes into sight. The room draws it from the original (also pages of a PDF
 * and frames on a scan) and answers with JPEG bytes.
 */
import { toMilliseconds } from "@feldspur/core/time";
import type { SendToRoom } from "./viewerPage.ts";

/** Takes the room's answers to `imageRefJPEGNeeded`. */
export interface ImageRefJPEGs {
  /**
   * Shows a picture the room delivered, or the note that it cannot be shown (`jpegBytes: null`), at its line and in the
   * dialog that enlarges it, if that is open; there the note is also announced to screen readers.
   */
  showImageRefJPEG: (imageRefIndex: number, jpegBytes: ArrayBuffer | null) => void;
  /** Lets go of all pictures, as the page goes away. */
  releaseImageRefJPEGs: () => void;
}

/** A picture is asked for this far before it scrolls into sight, in px. */
const SIGHT_MARGIN_PX = 400;
/**
 * A picture in sight that has not come after this long is asked for again: more than the room takes for all pictures in
 * sight while an export keeps the machine busy.
 */
const OVERDUE_DURATION_MS = toMilliseconds({ minutes: 1 });
/**
 * How often a picture that does not arrive is asked for again; after that its place stays empty until it is scrolled to
 * again.
 */
const OVERDUE_LIMIT_COUNT = 2;
/** What is shown in place of a picture the room could not draw. */
const NO_PICTURE_TEXT = "[Bild lässt sich hier nicht zeigen, siehe Originaldatei]";

/**
 * Asks the room for each picture of the skeleton while it is in sight, until it comes: not for one that was scrolled
 * past, and again for one that does not come.
 */
export function requestImageRefJPEGsInSight(frameDocument: Document, sendToRoom: SendToRoom): ImageRefJPEGs {
  /** The pictures asked for and not here yet, by `imageRefIndex`, each with the timer that asks again. */
  const overdueTimers = new Map<number, ReturnType<typeof setTimeout>>();
  /** Asks for a picture, and again when it does not come. */
  const askForPicture = (imageRefIndex: number, overdueCount = 0) => {
    sendToRoom({ type: "imageRefJPEGNeeded", imageRefIndex, isOverdue: overdueCount > 0 });
    const askAgain = () => {
      if (overdueCount < OVERDUE_LIMIT_COUNT) askForPicture(imageRefIndex, overdueCount + 1);
    };
    overdueTimers.set(imageRefIndex, setTimeout(askAgain, OVERDUE_DURATION_MS));
  };
  /** Whether the dialog that enlarges a picture is open with this one: it is seen there, wherever its line is. */
  const isEnlarged = (imageRefIndex: number) =>
    frameDocument.querySelector(`dialog[open] img[data-img="${imageRefIndex}"]`) !== null;
  /** @returns Whether the picture was being waited for. */
  const stopWaitingForPicture = (imageRefIndex: number): boolean => {
    clearTimeout(overdueTimers.get(imageRefIndex));
    return overdueTimers.delete(imageRefIndex);
  };

  const sightObserver = new IntersectionObserver(
    (sightEntries) => {
      for (const { target, isIntersecting } of sightEntries) {
        const imageRefIndex = Number((target as HTMLElement).dataset.img);
        if (isIntersecting && !overdueTimers.has(imageRefIndex)) askForPicture(imageRefIndex);
        if (!isIntersecting && !isEnlarged(imageRefIndex) && stopWaitingForPicture(imageRefIndex))
          sendToRoom({ type: "imageRefJPEGNoLongerNeeded", imageRefIndex });
      }
    },
    // `scrollMargin`, not `rootMargin`: the pictures are in lists that scroll by themselves inside the page, and those
    // cut off what the margin around the page would add.
    { scrollMargin: `${SIGHT_MARGIN_PX}px` } as IntersectionObserverInit,
  );
  for (const image of frameDocument.querySelectorAll("img[data-img]")) sightObserver.observe(image);
  const jpegAddresses: string[] = [];

  /** The note in place of a picture. */
  const createNoPictureNote = () => {
    const note = frameDocument.createElement("span");
    note.className = "no-image";
    note.textContent = NO_PICTURE_TEXT;
    return note;
  };

  return {
    releaseImageRefJPEGs: () => {
      sightObserver.disconnect();
      for (const imageRefIndex of overdueTimers.keys()) stopWaitingForPicture(imageRefIndex);
      jpegAddresses.splice(0).forEach((jpegAddress) => URL.revokeObjectURL(jpegAddress));
    },
    showImageRefJPEG: (imageRefIndex, jpegBytes) => {
      stopWaitingForPicture(imageRefIndex);
      // Two while the dialog that enlarges it is open: it shows a copy.
      const images = [...frameDocument.querySelectorAll<HTMLImageElement>(`img[data-img="${imageRefIndex}"]`)];
      if (images.length === 0) return;
      for (const image of images) sightObserver.unobserve(image);
      if (!jpegBytes) {
        // Screen readers have read in the dialog that the picture is still loading (`runtime.ts`), and would not
        // learn that the note has taken its place.
        const lightboxStatus = frameDocument.getElementById("lightbox-status");
        if (lightboxStatus && images.some((image) => image.closest("dialog[open]")))
          lightboxStatus.textContent = NO_PICTURE_TEXT;
        for (const image of images) (image.closest(".image") ?? image).replaceWith(createNoPictureNote());
        return;
      }
      const jpegAddress = URL.createObjectURL(new Blob([jpegBytes], { type: "image/jpeg" }));
      jpegAddresses.push(jpegAddress);
      for (const image of images) image.src = jpegAddress;
    },
  };
}
