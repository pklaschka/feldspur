/**
 * The picture of one scan page: the image itself, or the page of a PDF drawn by pdf.js (`usePDFPagePainter` of
 * `platform`, which the state gallery replaces by a stand-in).
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { SourceView } from "../../../../shared/api.ts";
import { useMediaAddress, usePDFPagePainter } from "../../../platform/index.ts";
import styles from "./ScanPagePicture.module.css";

/** Properties of `ScanPagePicture`. */
export interface ScanPagePictureProps {
  /** The scan: an image or a PDF. */
  scan: Pick<SourceView, "id" | "isPDF" | "fileName">;
  /** Which page of a PDF, from 0; 0 for an image. */
  scanPageIndex: number;
  /** How many device pixels wide a PDF page is drawn; changes when the page is zoomed far in. */
  resolutionWidthPx: number;
  /** Reports the picture's width divided by its height, as the file holds it (not turned), once it is known. */
  onMeasured: (aspectRatio: number) => void;
}

/**
 * The picture of a scan page, upright as the file holds it: an `<img>` for an image scan, a `<canvas>` for a page of a
 * PDF. It fills the box its parent gives it; the parent learns the proportions through `onMeasured` and turns the
 * picture with CSS. A PDF page that cannot be drawn says so in its place.
 */
export function ScanPagePicture(props: ScanPagePictureProps) {
  const { t } = useLingui();
  const { scan, scanPageIndex, resolutionWidthPx } = props;
  const getMediaAddress = useMediaAddress();
  const paintPDFPage = usePDFPagePainter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [failedPDFPageKey, setFailedPDFPageKey] = useState<string | null>(null);
  const pdfPageKey = `${scan.id}#${scanPageIndex}`;
  const reportMeasured = useEffectEvent(props.onMeasured);
  // Syncs the canvas with the PDF page and resolution asked for: draws the page into it, aborting a drawing that a
  // newer one replaces, and reports the page's proportions once it is drawn.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!scan.isPDF || !canvas) return;
    const abortController = new AbortController();
    paintPDFPage(canvas, { sourceId: scan.id, scanPageIndex }, resolutionWidthPx, abortController.signal).then(
      () => {
        if (canvas.height > 0) reportMeasured(canvas.width / canvas.height);
      },
      () => {
        // A drawing that was aborted made way for the next one; any other failure is shown in the page's place.
        if (!abortController.signal.aborted) setFailedPDFPageKey(`${scan.id}#${scanPageIndex}`);
      },
    );
    return () => abortController.abort();
  }, [scan.id, scan.isPDF, scanPageIndex, resolutionWidthPx, paintPDFPage]);
  const fileName = scan.fileName;
  const pictureName = t({
    comment: "Name of the picture of a scanned diary page for screen readers; {fileName} is the scan's file name",
    message: `Scan ${fileName}`,
  });
  if (!scan.isPDF) {
    return (
      <img
        className={styles.scanPagePicture}
        src={getMediaAddress(scan.id)}
        alt={pictureName}
        draggable={false}
        onLoad={(event) => {
          const image = event.currentTarget;
          if (image.naturalHeight > 0) props.onMeasured(image.naturalWidth / image.naturalHeight);
        }}
      />
    );
  }
  if (failedPDFPageKey === pdfPageKey) {
    return (
      <p className={styles.failure}>
        <Trans>Diese PDF-Seite lässt sich nicht anzeigen.</Trans>
      </p>
    );
  }
  return <canvas ref={canvasRef} className={styles.scanPagePicture} role="img" aria-label={pictureName} />;
}
