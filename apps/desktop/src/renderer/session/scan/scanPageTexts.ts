/**
 * The words for the pages of a PDF scan in the lightbox (`PictureThumbnailPager`, `FilePictureLightbox`): the one place where the
 * lightbox calls them “Scanseite” (the raw page of the scan, which need not be the page number of the notebook).
 * The word is the glossary's; should it change, it changes here.
 */
import { msg } from "@lingui/core/macro";
import type { MessageDescriptor } from "@lingui/core";
import type { LightboxPictureStep } from "./lightboxPictures.ts";

/** Name of the thumbnail pager below a PDF page in the lightbox. */
export const SCAN_PAGE_THUMBNAIL_PAGER_NAME = msg({
  comment: "Name of the strip of small pictures below a page of a PDF scan shown large",
  message: "Scanseiten",
});

/** Names of ‹ and › below a PDF page in the lightbox. */
export const SCAN_PAGE_STEP_LABELS = {
  previous: msg({
    comment: "Button below a page of a PDF scan shown large: the scan page before it",
    message: "Vorige Scanseite",
  }),
  next: msg({
    comment: "Button below a page of a PDF scan shown large: the scan page after it",
    message: "Nächste Scanseite",
  }),
} as const satisfies Record<LightboxPictureStep, MessageDescriptor>;

/**
 * Which page of a PDF scan is meant, as “Scanseite 17 von 40”, or “Scanseite 17 von 40 · S. 12” where the page's
 * number in the notebook is known: beside the thumbnail pager for the page in the lightbox, and as the name of each small picture.
 *
 * @param scanPagePosition.scanPageNumberInScan Which page of the scan, from 1.
 * @param scanPagePosition.diaryPageLabel How the page is called in the notebook (“12”, “8–9”); `null` while not
 *   counted.
 */
export function getScanPagePositionMessage(scanPagePosition: {
  scanPageNumberInScan: number;
  scanPageCount: number;
  diaryPageLabel: string | null;
}): MessageDescriptor {
  const { scanPageNumberInScan, scanPageCount, diaryPageLabel } = scanPagePosition;
  if (diaryPageLabel === null) {
    return msg({
      comment:
        "Which scan page (page of a PDF scan) is meant, beside or in the strip of small pictures below the page shown large; the page has no label in the notebook yet",
      message: `Scanseite ${scanPageNumberInScan} von ${scanPageCount}`,
    });
  }
  return msg({
    comment:
      "Which scan page (page of a PDF scan) is meant, beside or in the strip of small pictures below the page shown large, and after the dot how the page is called in the notebook (“S.” = “Seite”, e.g. “S. 2–3”)",
    message: `Scanseite ${scanPageNumberInScan} von ${scanPageCount} · S. ${diaryPageLabel}`,
  });
}
