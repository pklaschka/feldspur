/**
 * Which pictures of a file can be shown large, one after the other (`FilePictureLightbox.tsx`). Pure calculation from
 * the session's view, tested in `apps/desktop/test/renderer/platform/large-pictures.test.ts`.
 */
import type { ScanPageView, SessionView, SourceView } from "../../../shared/api/index.ts";

/** One picture to show large: an image file, or a page of a PDF scan. */
export interface LargePicture {
  source: SourceView;
  /** Which page of the file it is, how the project shows it turned, and how the page is called in the notebook. */
  scanPage: Pick<ScanPageView, "scanPageIndex" | "rotationDegrees" | "isScanSpread" | "diaryPageLabel">;
}

/** The only page of an image the session lists no scan page for (a photo, a further image of a diary page). */
const UNTURNED_SINGLE_SCAN_PAGE = {
  scanPageIndex: 0,
  rotationDegrees: 0,
  isScanSpread: false,
  diaryPageLabel: null,
} as const satisfies LargePicture["scanPage"];

/** The ways from one large picture to another; the value is what the step adds to its place in the order. */
export const LARGE_PICTURE_STEPS = {
  /** The picture before (‹, ←). */
  previous: -1,
  /** The picture after (›, →). */
  next: 1,
} as const satisfies Record<string, number>;

/** A way from one large picture to another (`LARGE_PICTURE_STEPS`). */
export type LargePictureStep = keyof typeof LARGE_PICTURE_STEPS;

/** How many small pictures the strip below a large picture holds at most on each side of the shown one. */
const STRIP_NEIGHBOUR_COUNT = 5;

/**
 * The pictures that belong together with a file, in the order they are paged through: the image of the diary page (or
 * the photo on top of a stack) first, then its further images; of a PDF scan each page.
 *
 * @returns An empty list for a file without a picture.
 */
export function getLargePictures(
  sessionView: Pick<SessionView, "sources" | "scanPages">,
  source: SourceView,
): LargePicture[] {
  if (!hasLargePicture(source)) return [];
  const mainImage = sessionView.sources.find((otherSource) => otherSource.id === source.mainImageId) ?? source;
  const furtherImages = sessionView.sources.filter((otherSource) => otherSource.mainImageId === mainImage.id);
  return [mainImage, ...furtherImages].filter(hasLargePicture).flatMap((image) => {
    const scanPages = sessionView.scanPages.filter((scanPage) => scanPage.sourceId === image.id);
    return (scanPages.length > 0 ? scanPages : [UNTURNED_SINGLE_SCAN_PAGE]).map((scanPage) => ({
      source: image,
      scanPage,
    }));
  });
}

/**
 * Whether the pictures are the pages of one PDF scan and nothing else: then they are counted as scan pages (“Scanseite
 * 17 von 40”), otherwise as pictures (“Bild 2 von 3”).
 */
export function arePagesOfOnePDF(largePictures: readonly LargePicture[]): boolean {
  const firstSource = largePictures[0]?.source;
  return (
    firstSource !== undefined &&
    firstSource.isPDF &&
    largePictures.every((largePicture) => largePicture.source.id === firstSource.id)
  );
}

/**
 * What the pictures show, in words (“Beschreibung”): the description of the photo on top of the stack, which the
 * project keeps for the stack as a whole (stacking joins the photos' descriptions there and empties the others,
 * `main/diary/page-images.ts`). So it reads the same at every picture of the stack.
 *
 * @returns An empty text where nothing was written down.
 */
export function getImageDescriptionOfLargePictures(largePictures: readonly LargePicture[]): string {
  return largePictures[0]?.source.imageDescription ?? "";
}

/**
 * Which of the pictures the strip of small pictures holds: up to `STRIP_NEIGHBOUR_COUNT` on each side of the shown one.
 * At either end of the pictures the strip keeps its length where it can, so it does not shrink while paging.
 *
 * @param shownPictureIndex Which picture is shown large, from 0.
 * @returns The first and the last picture in the strip, by their place among the pictures, from 0.
 */
export function getPictureStripRange(
  shownPictureIndex: number,
  pictureCount: number,
): { firstPictureIndex: number; lastPictureIndex: number } {
  const stripLength = Math.min(pictureCount, 2 * STRIP_NEIGHBOUR_COUNT + 1);
  const latestFirstPictureIndex = pictureCount - stripLength;
  const firstPictureIndex = Math.min(Math.max(0, shownPictureIndex - STRIP_NEIGHBOUR_COUNT), latestFirstPictureIndex);
  return { firstPictureIndex, lastPictureIndex: firstPictureIndex + stripLength - 1 };
}

/** What tells one large picture from every other: its file and its page. */
export function getLargePictureKey(largePicture: LargePicture): string {
  return `${largePicture.source.id}#${largePicture.scanPage.scanPageIndex}`;
}

/** Whether a file has a picture to show large: a photo, an image scan, or a PDF scan of the diary. */
export function hasLargePicture(source: Pick<SourceView, "sourceKind" | "isPDF" | "previewable">): boolean {
  return source.isPDF ? source.sourceKind === "diary" : source.previewable;
}
