/**
 * The images of a line or a context item as HTML for the viewer's page (`html.ts`): embedded in the HTML file, empty
 * places in the app, which loads each image when it comes into sight.
 */
import type { Still } from "../montage/index.ts";
import { escapeHtml } from "./html-parts.ts";
import type { ImageRef } from "../session-transcript/index.shared.ts";

/** The images of one line or context item. */
export interface ImagesHtmlInput {
  imageRefs: readonly ImageRef[];
  /** The rendered images in the order of `imageRefs`; `null` or missing: not embedded. */
  stills: readonly (Still | null)[];
  /** What the enlarged image is named by; with several images each also says which of them it is. */
  caption: string;
  /** A diary page that is there only as a scan, not typed up. */
  isScanOnly: boolean;
}

/**
 * All images of a line or a context item; empty without any.
 *
 * @param imageRefsToLoad Only in the app: the images are left empty, and what is to be loaded for them is added here.
 */
export function formatImagesHtml(input: ImagesHtmlInput, imageRefsToLoad?: ImageRef[]): string {
  const { imageRefs, stills, isScanOnly } = input;
  if (!imageRefs.length) return "";
  const sharedCaption = isScanOnly ? `${input.caption} (nur Scan, nicht abgetippt)` : input.caption;
  const imagesHtml = imageRefs.map((imageRef, imageIndex) => {
    const caption =
      imageRefs.length > 1 ? `${sharedCaption} · Bild ${imageIndex + 1} von ${imageRefs.length}` : sharedCaption;
    return imageRefsToLoad
      ? formatImagePlaceHtml(imageRef, imageRefsToLoad.push(imageRef) - 1, caption)
      : formatEmbeddedImageHtml(imageRef, stills[imageIndex] ?? null, caption);
  });
  return `<div class="images">${imagesHtml.join("")}</div>`;
}

/** An embedded image as a button (the script enlarges it), named by `caption`; without an image the text says so. */
function formatEmbeddedImageHtml(imageRef: ImageRef, still: Still | null, caption: string): string {
  if (!still) {
    const pageText = imageRef.diaryEntryFrame ? `S. ${imageRef.diaryEntryFrame.scanPageIndex + 1} ` : "";
    return `<span class="no-image">${escapeHtml(`[Scan ${pageText}nicht eingebettet, siehe Originaldatei]`)}</span>`;
  }
  const source = `data:image/jpeg;base64,${still.jpegData.toString("base64")}`;
  return `<button class="image" type="button" aria-label="Bild vergrößern: ${escapeHtml(caption)}"><img src="${source}" width="${still.width}" height="${still.height}" alt="${escapeHtml(imageRef.imageDescription ?? caption)}" loading="lazy" decoding="async"></button>`;
}

/** The place of an image the app loads itself, by its number in `ViewerParts.images`. */
function formatImagePlaceHtml(imageRef: ImageRef, imageRefIndex: number, caption: string) {
  return `<button class="image" type="button" aria-label="Bild vergrößern: ${escapeHtml(caption)}"><img data-img="${imageRefIndex}" alt="${escapeHtml(imageRef.imageDescription ?? caption)}"></button>`;
}
