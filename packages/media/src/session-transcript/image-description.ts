/**
 * The description of an image file (= „Bildbeschreibung“, `Source.imageDescription`) in the session transcript: as text
 * below the image's line and as the image's alternative text. Used by `session-transcript.ts` (photos in the
 * chronology) and `context.ts` (images kept as context). A stack of photos that show the same stands in one entry with all
 * its photos, the one on top first; a line names the others. The description is the one of the photo on top.
 */
import type { Source } from "@feldspur/core";
import type { ImageRef } from "./session-transcript-model.shared.ts";

/** The description of an image as a line of text below what else is said about it; empty without one. */
export function formatImageDescription(source: Pick<Source, "imageDescription">) {
  return source.imageDescription ? `Bildbeschreibung: ${source.imageDescription}` : "";
}

/** The reference to a whole image file, with its description (= „Bildbeschreibung“) if it has one. */
export function toImageRef(source: Pick<Source, "id" | "imageDescription">): ImageRef {
  return {
    sourceId: source.id,
    ...(source.imageDescription ? { imageDescription: source.imageDescription } : {}),
  };
}

/**
 * Says that a photo lies on top of a stack of photos that show the same, and names the others; empty for a single
 * photo.
 *
 * @param furtherPhotos The photos below the one on top.
 */
export function formatPhotoStack(furtherPhotos: readonly Pick<Source, "label" | "fileName">[]) {
  return furtherPhotos.length > 0
    ? `Stapel aus ${furtherPhotos.length + 1} Fotos, weitere: ${furtherPhotos.map(({ label, fileName }) => `${label} ${fileName}`).join(", ")}`
    : "";
}
