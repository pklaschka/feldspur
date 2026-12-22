import type { ScanPageView, SourceView } from "../../../../../shared/api.ts";
import { ShownScanPagePicture, useShownScanPageAspectRatio } from "../../../../session/index.ts";

/** How many device pixels wide a PDF page is drawn when shown large. */
const LARGE_PDF_RESOLUTION_WIDTH_PX = 2400;

/** The scan page as the lightbox shows it, turned as in the diary transcription sheet. */
export function LargeScanPage(props: { scan: SourceView; scanPage: ScanPageView }) {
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
