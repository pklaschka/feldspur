import type { ScanPageView } from "../../../shared/api.ts";
import type { ScanPagePictureProps } from "./ScanPagePicture.tsx";
import { ShownScanPagePicture, useShownScanPageAspectRatio } from "./ShownScanPagePicture.tsx";

/** Properties of `LargeScanPage`. */
export interface LargeScanPageProps {
  /** The scan, or a photo, which is a single upright page. */
  scan: ScanPagePictureProps["scan"];
  scanPage: Pick<ScanPageView, "scanPageIndex" | "rotationDegrees" | "isScanSpread">;
  /** The picture cannot be shown, or is tried once more (`ScanPagePictureProps.onFailureChange`). */
  onFailureChange?: (isFailed: boolean) => void;
}

/** How many device pixels wide a PDF page is drawn when shown large. */
const LARGE_PDF_RESOLUTION_WIDTH_PX = 2400;

/** The scan page as the lightbox shows it, turned as the project shows it everywhere. */
export function LargeScanPage(props: LargeScanPageProps) {
  const [shownAspectRatio, setPictureAspectRatio] = useShownScanPageAspectRatio(props.scanPage);
  return (
    <ShownScanPagePicture
      {...props}
      shownAspectRatio={shownAspectRatio}
      onPictureMeasured={setPictureAspectRatio}
      resolutionWidthPx={LARGE_PDF_RESOLUTION_WIDTH_PX}
    />
  );
}
