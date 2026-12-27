/**
 * Which pictures of a file can be shown large, one after the other (`FilePictureLightbox.tsx`). Pure calculation from
 * the session's view, tested in `apps/desktop/test/large-pictures.test.ts`.
 */
import type { ScanPageView, SessionView, SourceView } from "../../../shared/api.ts";

/** One picture to show large: an image file, or a page of a PDF scan. */
export interface LargePicture {
  source: SourceView;
  /** Which page of the file it is, and how the project shows it turned. */
  scanPage: Pick<ScanPageView, "scanPageIndex" | "rotationDegrees" | "isScanSpread">;
}

/** The only page of an image the session lists no scan page for (a photo, a further image of a diary page). */
const UNTURNED_SINGLE_SCAN_PAGE = {
  scanPageIndex: 0,
  rotationDegrees: 0,
  isScanSpread: false,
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

/** Whether a file has a picture to show large: a photo, an image scan, or a PDF scan of the diary. */
export function hasLargePicture(source: Pick<SourceView, "sourceKind" | "isPDF" | "previewable">): boolean {
  return source.isPDF ? source.sourceKind === "diary" : source.previewable;
}
