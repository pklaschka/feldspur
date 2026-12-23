/**
 * The pictures of the session transcript and the context: the skeleton holds empty `<img data-img="n">`, and the page
 * asks the room for each picture as it comes into sight. The room draws it from the original (also pages of a PDF
 * and frames on a scan) and answers with JPEG bytes.
 */
import type { SendToRoom } from "./viewerPage.ts";

/** A picture is asked for this far before it scrolls into sight, in px. */
const SIGHT_MARGIN_PX = 400;
/** What stands in place of a picture the room could not draw. */
const NO_PICTURE_TEXT = "[Bild lässt sich hier nicht zeigen, siehe Originaldatei]";

/** Takes the room's answers to `imageRefJPEGNeeded`. */
export interface ImageRefJPEGs {
  /** Shows a picture the room delivered, or the note that it cannot be shown (`jpegBytes: null`). */
  showImageRefJPEG: (imageRefIndex: number, jpegBytes: ArrayBuffer | null) => void;
  /** Lets go of all pictures, as the page goes away. */
  releaseImageRefJPEGs: () => void;
}

/** Asks the room for each picture of the skeleton as it comes into sight, once. */
export function requestImageRefJPEGsInSight(frameDocument: Document, sendToRoom: SendToRoom): ImageRefJPEGs {
  const sightObserver = new IntersectionObserver(
    (sightEntries) => {
      for (const sightEntry of sightEntries) {
        if (!sightEntry.isIntersecting) continue;
        sightObserver.unobserve(sightEntry.target);
        sendToRoom({
          type: "imageRefJPEGNeeded",
          imageRefIndex: Number((sightEntry.target as HTMLElement).dataset.img),
        });
      }
    },
    // `scrollMargin`, not `rootMargin`: the pictures lie in lists that scroll by themselves inside the page, and those
    // cut off what the margin around the page would add.
    { scrollMargin: `${SIGHT_MARGIN_PX}px` } as IntersectionObserverInit,
  );
  for (const image of frameDocument.querySelectorAll("img[data-img]")) sightObserver.observe(image);
  const jpegAddresses: string[] = [];
  return {
    releaseImageRefJPEGs: () => jpegAddresses.splice(0).forEach((jpegAddress) => URL.revokeObjectURL(jpegAddress)),
    showImageRefJPEG: (imageRefIndex, jpegBytes) => {
      const image = frameDocument.querySelector<HTMLImageElement>(`img[data-img="${imageRefIndex}"]`);
      if (!image) return;
      if (jpegBytes) {
        const jpegAddress = URL.createObjectURL(new Blob([jpegBytes], { type: "image/jpeg" }));
        jpegAddresses.push(jpegAddress);
        image.src = jpegAddress;
        return;
      }
      const note = frameDocument.createElement("span");
      note.className = "no-image";
      note.textContent = NO_PICTURE_TEXT;
      (image.closest(".image") ?? image).replaceWith(note);
    },
  };
}
