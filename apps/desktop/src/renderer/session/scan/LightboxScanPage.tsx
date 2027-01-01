import type { ScanPageView } from "../../../shared/api/index.ts";
import type { ScanPagePictureProps } from "./ScanPagePicture.tsx";
import { ShownScanPagePicture, useShownScanPageAspectRatio } from "./ShownScanPagePicture.tsx";

/** Properties of `LightboxScanPage`. */
export interface LightboxScanPageProps {
  /** The scan, or a photo, which is a single upright page. */
  scan: ScanPagePictureProps["scan"];
  scanPage: Pick<ScanPageView, "scanPageIndex" | "rotationDegrees" | "isScanSpread">;
  /** The picture cannot be shown, or is tried once more (`ScanPagePictureProps.onFailureChange`). */
  onFailureChange?: (isFailed: boolean) => void;
  /** The picture is there: loaded or drawn. */
  onShown?: () => void;
}

/** How many device pixels wide a PDF page is drawn when in the lightbox. */
const LIGHTBOX_PDF_RESOLUTION_WIDTH_PX = 2400;

/**
 * The scan page as the lightbox shows it, turned as the project shows it everywhere. Until its picture is there it
 * shows nothing, so the dark stage stays calm while paging.
 */
export function LightboxScanPage(props: LightboxScanPageProps) {
  const [shownAspectRatio, setPictureAspectRatio] = useShownScanPageAspectRatio(props.scanPage);
  return (
    <ShownScanPagePicture
      {...props}
      shownAspectRatio={shownAspectRatio}
      onPictureMeasured={(pictureAspectRatio) => {
        setPictureAspectRatio(pictureAspectRatio);
        props.onShown?.();
      }}
      hasTransparentBackground
      resolutionWidthPx={LIGHTBOX_PDF_RESOLUTION_WIDTH_PX}
    />
  );
}
