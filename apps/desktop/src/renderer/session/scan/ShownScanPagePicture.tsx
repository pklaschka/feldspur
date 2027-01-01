/**
 * A scan page turned as the project shows it: the background for a crop, for the frames lying on it, and for the page in the
 * lightbox.
 */
import { type ReactNode, useState } from "react";
import type { ScanPageView } from "../../../shared/api/index.ts";
import { toCSSVars } from "../../ui/index.ts";
import { isTurnedSideways } from "../../model/index.ts";
import { ScanPagePicture, type ScanPagePictureProps } from "./ScanPagePicture.tsx";
import styles from "./ShownScanPagePicture.module.css";

/** Properties of `ShownScanPagePicture`. */
export interface ShownScanPagePictureProps {
  scan: ScanPagePictureProps["scan"];
  scanPage: Pick<ScanPageView, "scanPageIndex" | "rotationDegrees">;
  /** Width divided by height of the page as shown (`useShownScanPageAspectRatio`). */
  shownAspectRatio: number;
  /** The picture has measured itself: its width divided by its height, as the file holds it. */
  onPictureMeasured: (pictureAspectRatio: number) => void;
  /** How many device pixels wide a PDF page is drawn; enough for a page as wide as the room by default. */
  resolutionWidthPx?: number;
  /** The picture cannot be shown, or is tried once more (`ScanPagePictureProps.onFailureChange`). */
  onFailureChange?: (isFailed: boolean) => void;
  /**
   * Whether the page has a transparent background instead of its own light one while its picture is not there yet: on
   * the dark stage of the lightbox, where a light sheet would flash up between two pictures.
   */
  hasTransparentBackground?: boolean;
  /** What is on top of the page, placed in percent of it, such as the frames of the entries. */
  children?: ReactNode;
}

/** How many device pixels wide a PDF page is drawn unless a place asks for more. */
const PDF_RESOLUTION_WIDTH_PX = 1800;

/**
 * Width by height of a page before its picture has measured itself: one upright page (A-series), or two side by side.
 */
const ESTIMATED_SCAN_PAGE_ASPECT_RATIO = 0.707;
const ESTIMATED_SCAN_SPREAD_ASPECT_RATIO = 1.414;

/**
 * A scan page turned clockwise by its `rotationDegrees`, as wide as its parent and as high as its proportions make
 * it. Whatever comes as `children` is on top of it and is placed in percent of the page as shown.
 */
export function ShownScanPagePicture(props: ShownScanPagePictureProps) {
  const { rotationDegrees } = props.scanPage;
  return (
    <div
      className={styles.shownScanPagePicture}
      data-turned-sideways={isTurnedSideways(rotationDegrees) || undefined}
      data-transparent-background={props.hasTransparentBackground || undefined}
      style={toCSSVars({
        "shown-aspect-ratio": String(props.shownAspectRatio),
        "scan-page-rotation-angle": `${rotationDegrees}deg`,
      })}
    >
      <div className={styles.picture}>
        <ScanPagePicture
          scan={props.scan}
          scanPageIndex={props.scanPage.scanPageIndex}
          resolutionWidthPx={props.resolutionWidthPx ?? PDF_RESOLUTION_WIDTH_PX}
          onMeasured={props.onPictureMeasured}
          onFailureChange={props.onFailureChange}
          rotationDegrees={rotationDegrees}
        />
      </div>
      {props.children}
    </div>
  );
}

/**
 * The proportions of a scan page as shown (turned): an estimate until the picture has measured itself, so the layout
 * does not jump while a PDF page is drawn.
 *
 * @returns Width divided by height of the page as shown, and the function the picture reports its own proportions to.
 */
export function useShownScanPageAspectRatio(scanPage: Pick<ScanPageView, "isScanSpread" | "rotationDegrees">) {
  const [pictureAspectRatio, setPictureAspectRatio] = useState<number | null>(null);
  const isSideways = isTurnedSideways(scanPage.rotationDegrees);
  const estimatedAspectRatio = scanPage.isScanSpread
    ? ESTIMATED_SCAN_SPREAD_ASPECT_RATIO
    : ESTIMATED_SCAN_PAGE_ASPECT_RATIO;
  const shownAspectRatio =
    pictureAspectRatio === null ? estimatedAspectRatio : isSideways ? 1 / pictureAspectRatio : pictureAspectRatio;
  return [shownAspectRatio, setPictureAspectRatio] as const;
}
