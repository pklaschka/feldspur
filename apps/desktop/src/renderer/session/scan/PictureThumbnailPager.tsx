/**
 * The thumbnail pager below a picture in the lightbox (`FilePictureLightbox`): where one is among the pictures
 * that belong together, and a click to each.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useRef } from "react";
import { IconButton, toCSSVars } from "../../ui/index.ts";
import {
  getLightboxPictureKey,
  getPictureThumbnailPagerRange,
  LIGHTBOX_PICTURE_STEPS,
  type LightboxPicture,
  type LightboxPictureStep,
} from "./lightboxPictures.ts";
import { ScanPagePicture } from "./ScanPagePicture.tsx";
import { getScanPagePositionMessage, SCAN_PAGE_STEP_LABELS, SCAN_PAGE_THUMBNAIL_PAGER_NAME } from "./scanPageTexts.ts";
import styles from "./PictureThumbnailPager.module.css";

/** Properties of `PictureThumbnailPager`. */
export interface PictureThumbnailPagerProps {
  /** The pictures that belong together, in the order they are paged through; more than one. */
  lightboxPictures: readonly LightboxPicture[];
  /** Which of them is in the lightbox, from 0. */
  shownPictureIndex: number;
  /**
   * Whether they are the pages of one PDF: then they are counted as scan pages, and each small picture has its number.
   */
  arePagesOfOnePDF: boolean;
  /** Asks for another picture, by its place in `lightboxPictures`. */
  onShowPicture: (pictureIndex: number) => void;
}

/** Which of the pictures that belong together one is, and how it is counted. */
interface PicturePositionProps {
  /** Its place among the pictures, from 1. */
  pictureNumber: number;
  pictureCount: number;
  /** Whether the pictures are the pages of one PDF scan: then it is a scan page (“Scanseite”), else a picture. */
  arePagesOfOnePDF: boolean;
  /** Of a scan page: how it is called in the notebook; `null` while not counted, and for a picture. */
  diaryPageLabel: string | null;
}

/** The key of each step, as the button's tooltip shows it. */
const STEP_KEY_LABELS = { previous: "←", next: "→" } as const satisfies Record<LightboxPictureStep, string>;

/** How many device pixels wide the small picture of a PDF page is drawn. */
const THUMBNAIL_PDF_RESOLUTION_WIDTH_PX = 120;

/**
 * ‹, the small pictures, ›: the photos of a stack, the images of a diary page or the pages of a PDF scan, the one
 * in the lightbox framed in the accent color. A click on a small picture opens it in the lightbox, ‹ and › (or the keys ← →, which
 * the lightbox listens to) the one before and after; at either end the button rests with `aria-disabled`, so it keeps
 * the focus. Of many pictures only those around the shown one are in the thumbnail pager, fading out where more follow. In a narrow
 * window the thumbnail pager is cut at its edges and keeps the shown picture in view.
 */
export function PictureThumbnailPager(props: PictureThumbnailPagerProps) {
  const { t, i18n } = useLingui();
  const { lightboxPictures, shownPictureIndex, arePagesOfOnePDF, onShowPicture } = props;
  const pictureCount = lightboxPictures.length;
  const thumbnailPagerRange = getPictureThumbnailPagerRange(shownPictureIndex, pictureCount);
  const shownThumbnail = useRef<HTMLLIElement>(null);
  // Syncs the scroll position of the thumbnail pager with the picture shown: its small picture is brought into view, which
  // matters where the window is too narrow for the whole thumbnail pager.
  useEffect(() => {
    shownThumbnail.current?.scrollIntoView?.({ block: "nearest", inline: "center" });
  }, [shownPictureIndex]);
  return (
    <nav
      className={styles.pictureThumbnailPager}
      data-pages={arePagesOfOnePDF || undefined}
      aria-label={
        arePagesOfOnePDF
          ? i18n._(SCAN_PAGE_THUMBNAIL_PAGER_NAME)
          : t({ comment: "Name of the strip of small pictures below a picture shown large", message: "Bilder" })
      }
    >
      <PictureStepButton {...props} pictureStep="previous" />
      <ol
        className={styles.thumbnails}
        data-more-before={thumbnailPagerRange.firstPictureIndex > 0 || undefined}
        data-more-after={thumbnailPagerRange.lastPictureIndex < pictureCount - 1 || undefined}
      >
        {lightboxPictures
          .slice(thumbnailPagerRange.firstPictureIndex, thumbnailPagerRange.lastPictureIndex + 1)
          .map((lightboxPicture, offsetInThumbnailPager) => {
            const pictureIndex = thumbnailPagerRange.firstPictureIndex + offsetInThumbnailPager;
            const isShown = pictureIndex === shownPictureIndex;
            return (
              <li
                key={getLightboxPictureKey(lightboxPicture)}
                ref={isShown ? shownThumbnail : undefined}
                className={styles.thumbnailItem}
              >
                <PictureThumbnailButton
                  lightboxPicture={lightboxPicture}
                  pictureNumber={pictureIndex + 1}
                  pictureCount={pictureCount}
                  isShown={isShown}
                  arePagesOfOnePDF={arePagesOfOnePDF}
                  onShow={() => onShowPicture(pictureIndex)}
                />
                {arePagesOfOnePDF && (
                  <small className={styles.pageNumber} data-shown={isShown || undefined} aria-hidden="true">
                    {pictureIndex + 1}
                  </small>
                )}
              </li>
            );
          })}
      </ol>
      <PictureStepButton {...props} pictureStep="next" />
    </nav>
  );
}

/**
 * “Bild 2 von 3” or “Scanseite 17 von 40 · S. 12” beside the thumbnail pager: which of the pictures is in the lightbox; of a PDF
 * scan the raw page of the scan and, where known, its page number in the notebook. A live region, so a screen reader
 * reads out where one is after paging.
 */
export function PicturePosition(props: PicturePositionProps) {
  return (
    <output className={styles.picturePosition}>
      <PicturePositionText {...props} />
    </output>
  );
}

/**
 * ‹ or ›: the picture before or after the shown one. At the end it leads past, it rests with `aria-disabled` and so
 * keeps the focus.
 */
function PictureStepButton(props: PictureThumbnailPagerProps & { pictureStep: LightboxPictureStep }) {
  const { t, i18n } = useLingui();
  const { pictureStep, shownPictureIndex, arePagesOfOnePDF } = props;
  const targetPictureIndex = shownPictureIndex + LIGHTBOX_PICTURE_STEPS[pictureStep];
  const labels = {
    previous: arePagesOfOnePDF
      ? i18n._(SCAN_PAGE_STEP_LABELS.previous)
      : t({
          comment: "Button below a picture shown large: the picture before it, of the same diary page or photo stack",
          message: "Voriges Bild",
        }),
    next: arePagesOfOnePDF
      ? i18n._(SCAN_PAGE_STEP_LABELS.next)
      : t({
          comment: "Button below a picture shown large: the picture after it, of the same diary page or photo stack",
          message: "Nächstes Bild",
        }),
  } satisfies Record<LightboxPictureStep, string>;
  return (
    <IconButton
      icon="chevron"
      className={styles.stepButton}
      data-step={pictureStep}
      label={labels[pictureStep]}
      keys={[STEP_KEY_LABELS[pictureStep]]}
      aria-disabled={props.lightboxPictures[targetPictureIndex] === undefined || undefined}
      onClick={() => props.onShowPicture(targetPictureIndex)}
    />
  );
}

/**
 * One small picture of the thumbnail pager as a button named by its place (“Bild 2 von 3”, “Scanseite 17 von 40 · S. 12”); the
 * shown one is `aria-current`.
 */
function PictureThumbnailButton(props: {
  lightboxPicture: LightboxPicture;
  pictureNumber: number;
  pictureCount: number;
  isShown: boolean;
  arePagesOfOnePDF: boolean;
  onShow: () => void;
}) {
  const { t, i18n } = useLingui();
  const { lightboxPicture, pictureNumber, pictureCount } = props;
  return (
    <button
      type="button"
      className={styles.thumbnail}
      aria-label={
        props.arePagesOfOnePDF
          ? i18n._(
              getScanPagePositionMessage({
                scanPageNumberInScan: pictureNumber,
                scanPageCount: pictureCount,
                diaryPageLabel: lightboxPicture.scanPage.diaryPageLabel,
              }),
            )
          : t({
              comment: "Name of a small picture in the strip below a picture shown large: shows that picture large",
              message: `Bild ${pictureNumber} von ${pictureCount}`,
            })
      }
      aria-current={props.isShown || undefined}
      onClick={props.onShow}
    >
      <span
        className={styles.thumbnailPicture}
        style={toCSSVars({ "thumbnail-rotation-angle": `${lightboxPicture.scanPage.rotationDegrees}deg` })}
      >
        <ScanPagePicture
          scan={lightboxPicture.source}
          scanPageIndex={lightboxPicture.scanPage.scanPageIndex}
          resolutionWidthPx={THUMBNAIL_PDF_RESOLUTION_WIDTH_PX}
          onMeasured={ignoreMeasuredAspectRatio}
          offersRetry={false}
          saysFailure={false}
        />
      </span>
    </button>
  );
}

/** The words of `PicturePosition`. */
function PicturePositionText(props: PicturePositionProps) {
  const { i18n } = useLingui();
  const { pictureNumber, pictureCount } = props;
  return props.arePagesOfOnePDF ? (
    i18n._(
      getScanPagePositionMessage({
        scanPageNumberInScan: pictureNumber,
        scanPageCount: pictureCount,
        diaryPageLabel: props.diaryPageLabel,
      }),
    )
  ) : (
    <Trans comment="Beside the strip of small pictures below a picture shown large: which of the pictures of the same diary page or photo stack is shown">
      Bild {pictureNumber} von {pictureCount}
    </Trans>
  );
}

/** A small picture fills its box whatever its proportions are (`object-fit`). */
function ignoreMeasuredAspectRatio() {}
