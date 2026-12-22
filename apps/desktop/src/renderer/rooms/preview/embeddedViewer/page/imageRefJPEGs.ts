/**
 * The pictures of the session transcript and the context: the skeleton holds empty `<img data-img="n">`, and the page
 * asks the room for each picture as it comes into sight. The room draws it from the original (also pages of a PDF
 * and frames on a scan) and answers with JPEG bytes.
 */
import type { SendToRoom } from "./viewerPage.ts";

/** A picture is asked for this far before it scrolls into sight, in px. */
const PICTURE_LEAD_PX = 400;
/** What stands in place of a picture the room could not draw. */
const NO_PICTURE_TEXT = "[Bild lässt sich hier nicht zeigen, siehe Originaldatei]";

/** Takes the room's answers to `imageRefJPEGNeeded`. */
export interface ImageRefJPEGs {
  /** Shows a picture the room delivered, or the note that it cannot be shown (`jpegBytes: null`). */
  showImageRefJPEG: (imageRefIndex: number, jpegBytes: ArrayBuffer | null) => void;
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
    { rootMargin: `${PICTURE_LEAD_PX}px` },
  );
  for (const image of frameDocument.querySelectorAll("img[data-img]")) sightObserver.observe(image);
  return {
    showImageRefJPEG: (imageRefIndex, jpegBytes) => {
      const image = frameDocument.querySelector<HTMLImageElement>(`img[data-img="${imageRefIndex}"]`);
      if (!image) return;
      if (jpegBytes) {
        image.src = URL.createObjectURL(new Blob([jpegBytes], { type: "image/jpeg" }));
        return;
      }
      const note = frameDocument.createElement("span");
      note.className = "no-image";
      note.textContent = NO_PICTURE_TEXT;
      (image.closest(".image") ?? image).replaceWith(note);
    },
  };
}
