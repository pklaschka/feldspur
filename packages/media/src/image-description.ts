/**
 * The description of an image file (= „Bildbeschreibung“, `Source.imageDescription`) in the session transcript: as text
 * below the image's line and as the image's alternative text. Used by `session-transcript.ts` (photos in the
 * chronology) and `context.ts` (images kept as context).
 */
import type { Source } from "@feldspur/core";
import type { ImageRef } from "./session-transcript.ts";

/** The reference to a whole image file, with its description (= „Bildbeschreibung“) if it has one. */
export function toImageRef(source: Pick<Source, "id" | "imageDescription">): ImageRef {
  return {
    sourceId: source.id,
    ...(source.imageDescription ? { imageDescription: source.imageDescription } : {}),
  };
}

/** The description of an image as a line of text below what else is said about it; empty without one. */
export const formatImageDescription = (source: Pick<Source, "imageDescription">) =>
  source.imageDescription ? `Bildbeschreibung: ${source.imageDescription}` : "";
