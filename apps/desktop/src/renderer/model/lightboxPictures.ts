/**
 * Which pictures of a file can be shown in the lightbox, one after the other (`FilePictureLightbox.tsx`). Pure
 * calculation from the session's view, tested in `apps/desktop/test/renderer/platform/lightbox-pictures.test.ts`.
 */
import type { ScanPageView, SessionView, SourceView } from "../../shared/api/index.ts";

/** One picture to show in the lightbox: an image file, or a page of a PDF scan. */
export interface LightboxPicture {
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
} as const satisfies LightboxPicture["scanPage"];

/** The ways from one lightbox picture to another; the value is what the step adds to its place in the order. */
export const LIGHTBOX_PICTURE_STEPS = {
  /** The picture before (‹, ←). */
  previous: -1,
  /** The picture after (›, →). */
  next: 1,
} as const satisfies Record<string, number>;

/** A way from one lightbox picture to another (`LIGHTBOX_PICTURE_STEPS`). */
export type LightboxPictureStep = keyof typeof LIGHTBOX_PICTURE_STEPS;

/** How many small pictures the thumbnail pager below a lightbox picture holds at most on each side of the shown one. */
const THUMBNAIL_PAGER_NEIGHBOUR_COUNT = 5;

/**
 * The pictures that belong together with a file, in the order they are paged through: the image of the diary page (or
 * the photo on top of a stack) first, then its further images; of a PDF scan each page.
 *
 * @returns An empty list for a file without a picture.
 */
export function getLightboxPictures(
  sessionView: Pick<SessionView, "sources" | "scanPages">,
  source: SourceView,
): LightboxPicture[] {
  if (!hasLightboxPicture(source)) return [];
  const mainImage = sessionView.sources.find((otherSource) => otherSource.id === source.mainImageId) ?? source;
  const furtherImages = sessionView.sources.filter((otherSource) => otherSource.mainImageId === mainImage.id);
  return [mainImage, ...furtherImages].filter(hasLightboxPicture).flatMap((image) => {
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
export function arePagesOfOnePDF(lightboxPictures: readonly LightboxPicture[]): boolean {
  const firstSource = lightboxPictures[0]?.source;
  return (
    firstSource !== undefined &&
    firstSource.isPDF &&
    lightboxPictures.every((lightboxPicture) => lightboxPicture.source.id === firstSource.id)
  );
}

/**
 * What the pictures show, in words (“Beschreibung”): the description of the photo on top of the stack, which the
 * project keeps for the stack as a whole (stacking joins the photos' descriptions there and empties the others,
 * `main/diary/page-images.ts`). So it reads the same at every picture of the stack.
 *
 * @returns An empty text where nothing was written down.
 */
export function getImageDescriptionOfLightboxPictures(lightboxPictures: readonly LightboxPicture[]): string {
  return lightboxPictures[0]?.source.imageDescription ?? "";
}

/**
 * Which of the pictures the thumbnail pager holds: up to `THUMBNAIL_PAGER_NEIGHBOUR_COUNT` on each side of the shown one.
 * At either end of the pictures the thumbnail pager keeps its length where it can, so it does not shrink while paging.
 *
 * @param shownPictureIndex Which picture is shown, from 0.
 * @returns The first and the last picture in the thumbnail pager, by their place among the pictures, from 0.
 */
export function getPictureThumbnailPagerRange(
  shownPictureIndex: number,
  pictureCount: number,
): { firstPictureIndex: number; lastPictureIndex: number } {
  const thumbnailPagerLength = Math.min(pictureCount, 2 * THUMBNAIL_PAGER_NEIGHBOUR_COUNT + 1);
  const latestFirstPictureIndex = pictureCount - thumbnailPagerLength;
  const firstPictureIndex = Math.min(
    Math.max(0, shownPictureIndex - THUMBNAIL_PAGER_NEIGHBOUR_COUNT),
    latestFirstPictureIndex,
  );
  return { firstPictureIndex, lastPictureIndex: firstPictureIndex + thumbnailPagerLength - 1 };
}

/** What tells one lightbox picture from every other: its file and its page. */
export function getLightboxPictureKey(lightboxPicture: LightboxPicture): string {
  return `${lightboxPicture.source.id}#${lightboxPicture.scanPage.scanPageIndex}`;
}

/** Whether a file has a picture to show in the lightbox: a photo, an image scan, or a PDF scan of the diary. */
export function hasLightboxPicture(source: Pick<SourceView, "sourceKind" | "isPDF" | "previewable">): boolean {
  return source.isPDF ? source.sourceKind === "diary" : source.previewable;
}

/**
 * At which of the pictures the lightbox opens: the page asked for of the file, else the file's first.
 *
 * @returns -1 when the file is not among the pictures.
 */
export function findOpenedPictureIndex(
  lightboxPictures: readonly LightboxPicture[],
  source: SourceView,
  openedScanPageIndex: number | undefined,
): number {
  const openedPageIndex = lightboxPictures.findIndex(
    (lightboxPicture) =>
      lightboxPicture.source.id === source.id && lightboxPicture.scanPage.scanPageIndex === openedScanPageIndex,
  );
  if (openedPageIndex !== -1) return openedPageIndex;
  return lightboxPictures.findIndex((lightboxPicture) => lightboxPicture.source.id === source.id);
}
