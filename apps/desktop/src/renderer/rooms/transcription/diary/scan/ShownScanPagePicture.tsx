/**
 * A scan page in the diary transcription sheet, turned as it is shown on the time axis, as the ground for a crop or for the
 * frames lying on it.
 */
import { useState, type ReactNode } from "react";
import type { ScanPageView, SourceView } from "../../../../../shared/api.ts";
import { isTurnedSideways, ScanPagePicture } from "../../../../session/index.ts";
import { toCSSVars } from "../../../../ui/index.ts";
import styles from "./ShownScanPagePicture.module.css";

/** How many device pixels wide a PDF page is drawn in the sheet. */
const PDF_RESOLUTION_WIDTH_PX = 1800;

/** Width by height of a page before its picture has measured itself: one upright page (A-series), or two side by side. */
const ESTIMATED_PAGE_ASPECT_RATIO = 0.707;
const ESTIMATED_SCAN_SPREAD_ASPECT_RATIO = 1.414;

/**
 * The proportions of a scan page as shown (turned): an estimate until the picture has measured itself, so the layout
 * does not jump while a PDF page is drawn.
 *
 * @returns Width divided by height of the page as shown, and the function the picture reports its own proportions to.
 */
export function useShownScanPageAspectRatio(scanPage: Pick<ScanPageView, "isScanSpread" | "rotationDegrees">) {
  const [pictureAspectRatio, setPictureAspectRatio] = useState<number | null>(null);
  const isSideways = isTurnedSideways(scanPage.rotationDegrees);
  const estimatedAspectRatio = scanPage.isScanSpread ? ESTIMATED_SCAN_SPREAD_ASPECT_RATIO : ESTIMATED_PAGE_ASPECT_RATIO;
  const shownAspectRatio =
    pictureAspectRatio === null ? estimatedAspectRatio : isSideways ? 1 / pictureAspectRatio : pictureAspectRatio;
  return [shownAspectRatio, setPictureAspectRatio] as const;
}

/** Properties of `ShownScanPagePicture`. */
export interface ShownScanPagePictureProps {
  scan: Pick<SourceView, "id" | "isPDF" | "fileName">;
  scanPage: Pick<ScanPageView, "scanPageIndex" | "rotationDegrees">;
  /** Width divided by height of the page as shown (`useShownScanPageAspectRatio`). */
  shownAspectRatio: number;
  /** The picture has measured itself: its width divided by its height, as the file holds it. */
  onPictureMeasured: (pictureAspectRatio: number) => void;
  /** What lies on the page in percent of it, such as the frames of the entries. */
  children?: ReactNode;
}

/**
 * A scan page turned clockwise by its `rotationDegrees`, as wide as its parent and as high as its proportions make
 * it. Whatever comes as `children` lies on it and is placed in percent of the page as shown.
 */
export function ShownScanPagePicture(props: ShownScanPagePictureProps) {
  const { rotationDegrees } = props.scanPage;
  return (
    <div
      className={styles.shownScanPagePicture}
      data-turned-sideways={isTurnedSideways(rotationDegrees) || undefined}
      style={toCSSVars({
        "shown-aspect-ratio": String(props.shownAspectRatio),
        "page-rotation-angle": `${rotationDegrees}deg`,
      })}
    >
      <div className={styles.picture}>
        <ScanPagePicture
          scan={props.scan}
          scanPageIndex={props.scanPage.scanPageIndex}
          resolutionWidthPx={PDF_RESOLUTION_WIDTH_PX}
          onMeasured={props.onPictureMeasured}
        />
      </div>
      {props.children}
    </div>
  );
}
