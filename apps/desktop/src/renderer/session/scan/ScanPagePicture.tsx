/**
 * The picture of one scan page: the image itself, or the page of a PDF drawn by pdf.js (`usePDFPagePainter` of
 * `platform`, which the state gallery replaces by a stand-in).
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { SourceView } from "../../../shared/api/index.ts";
import { useMediaAddress, usePDFPagePainter } from "../../platform/index.ts";
import { LinkButton, toCSSVars } from "../../ui/index.ts";
import styles from "./ScanPagePicture.module.css";

/** Properties of `ScanPagePicture`. */
export interface ScanPagePictureProps {
  /** The scan (an image or a PDF), or another file with a picture, such as a photo kept as context. */
  scan: Pick<SourceView, "id" | "sourceKind" | "isPDF" | "fileName">;
  /** Which page of a PDF, from 0; 0 for an image. */
  scanPageIndex: number;
  /**
   * How many device pixels wide a PDF page is drawn; changes when the page is zoomed far in. By default enough for a
   * page as wide as the room. An image file is shown as it is.
   */
  resolutionWidthPx?: number;
  /**
   * Reports the picture's width divided by its height, as the file holds it (not turned), once it is known. Left out
   * where nobody needs the proportions: a small picture fills the fixed box its parent gives it with `object-fit`.
   */
  onMeasured?: (aspectRatio: number) => void;
  /** Reports that the picture cannot be shown (`true`), and that it is tried once more (`false`). */
  onFailureChange?: (isFailed: boolean) => void;
  /** How far the parent turns the picture clockwise (0 by default): the sentence in its place is turned back by it. */
  rotationDegrees?: number;
  /**
   * What is shown in place of a picture that cannot be shown (`PICTURE_FAILURE_DISPLAYS`); `"message-and-retry"` by
   * default.
   */
  onFailureShow?: PictureFailureDisplay;
}

/** Properties of the picture itself: those of `ScanPagePicture`, and what it calls when it cannot be shown. */
type PictureProps = ScanPagePictureProps & { onFailed: () => void };

/** How many device pixels wide a PDF page is drawn unless a place asks for more or less. */
const PDF_RESOLUTION_WIDTH_PX = 1800;

/** What can be shown in place of a picture that cannot be shown, each with the parts it has. */
const PICTURE_FAILURE_DISPLAYS = {
  /** The sentence that the picture cannot be shown, and “Erneut laden”. */
  "message-and-retry": { hasMessage: true, hasRetryButton: true },
  /** The sentence alone: where screen readers do not reach, so a button there would be out of their reach. */
  message: { hasMessage: true, hasRetryButton: false },
  /**
   * Its place stays empty: for a small picture inside a button, where the caller says it (`onFailureChange`) or the
   * picture on the stage of the lightbox does.
   */
  nothing: { hasMessage: false, hasRetryButton: false },
} as const satisfies Record<string, { hasMessage: boolean; hasRetryButton: boolean }>;

/** What is shown in place of a picture that cannot be shown: the keys of `PICTURE_FAILURE_DISPLAYS`. */
type PictureFailureDisplay = keyof typeof PICTURE_FAILURE_DISPLAYS;

/**
 * The picture of a scan page, upright as the file holds it: an `<img>` for an image scan, a `<canvas>` for a page of a
 * PDF. It fills the box its parent gives it; the parent learns the proportions through `onMeasured` and turns the
 * picture with CSS (`rotationDegrees`). A picture that cannot be shown says so in its place, upright however the
 * page is turned, and offers to try again, unless `onFailureShow` asks for less; another page is tried by itself.
 */
export function ScanPagePicture(props: ScanPagePictureProps) {
  const { scan, scanPageIndex, onFailureChange } = props;
  const [failedPictureKey, setFailedPictureKey] = useState<string | null>(null);
  const pictureKey = `${scan.id}#${scanPageIndex}`;
  if (failedPictureKey === pictureKey) {
    const { hasMessage, hasRetryButton } = PICTURE_FAILURE_DISPLAYS[props.onFailureShow ?? "message-and-retry"];
    if (!hasMessage) return null;
    return (
      <PictureFailure
        scan={scan}
        rotationDegrees={props.rotationDegrees ?? 0}
        onRetry={
          hasRetryButton
            ? () => {
                setFailedPictureKey(null);
                onFailureChange?.(false);
              }
            : null
        }
      />
    );
  }
  const reportFailure = () => {
    setFailedPictureKey(pictureKey);
    onFailureChange?.(true);
  };
  const PictureOfFile = scan.isPDF ? PDFPagePicture : ImagePicture;
  return <PictureOfFile {...props} onFailed={reportFailure} />;
}

/** An image scan. */
function ImagePicture({ scan, onMeasured, onFailed }: PictureProps) {
  const getMediaAddress = useMediaAddress();
  return (
    <img
      className={styles.scanPagePicture}
      src={getMediaAddress(scan.id)}
      alt={usePictureName(scan)}
      draggable={false}
      onLoad={(event) => {
        const image = event.currentTarget;
        if (image.naturalHeight > 0) onMeasured?.(image.naturalWidth / image.naturalHeight);
      }}
      onError={onFailed}
    />
  );
}

/** A page of a PDF, drawn by pdf.js. */
function PDFPagePicture(props: PictureProps) {
  const { scan, scanPageIndex, onMeasured, onFailed } = props;
  const resolutionWidthPx = props.resolutionWidthPx ?? PDF_RESOLUTION_WIDTH_PX;
  const paintPDFPage = usePDFPagePainter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Hands the proportions of the drawn page to the caller, if it asked for them.
  const reportMeasured = useEffectEvent((aspectRatio: number) => onMeasured?.(aspectRatio));
  const reportFailed = useEffectEvent(onFailed);
  // Syncs the canvas with the PDF page and resolution asked for: draws the page into it, aborting a drawing that a
  // newer one replaces, and reports the page's proportions once it is drawn.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const abortController = new AbortController();
    paintPDFPage(canvas, { sourceId: scan.id, scanPageIndex }, resolutionWidthPx, abortController.signal).then(
      () => {
        if (canvas.height > 0) reportMeasured(canvas.width / canvas.height);
      },
      () => {
        // A drawing that was aborted made way for the next one; any other failure is shown in the page's place.
        if (!abortController.signal.aborted) reportFailed();
      },
    );
    return () => abortController.abort();
  }, [scan.id, scanPageIndex, resolutionWidthPx, paintPDFPage]);
  return <canvas ref={canvasRef} className={styles.scanPagePicture} role="img" aria-label={usePictureName(scan)} />;
}

/** The sentence in the place of a picture that cannot be shown. */
function PictureFailure(props: {
  scan: ScanPagePictureProps["scan"];
  rotationDegrees: number;
  onRetry: (() => void) | null;
}) {
  const { fileName, isPDF } = props.scan;
  return (
    <div
      className={styles.pictureFailure}
      style={toCSSVars({ "upright-rotation-angle": `${-props.rotationDegrees}deg` })}
    >
      <p>
        {isPDF ? (
          <Trans>Diese PDF-Seite lässt sich nicht anzeigen.</Trans>
        ) : (
          <Trans comment="In the place of a picture (scan or photo) that could not be loaded; {fileName}: its file name">
            {fileName} lässt sich nicht anzeigen.
          </Trans>
        )}
      </p>
      {props.onRetry && (
        // On the time axis a press on the page draws a frame; one on this button does not.
        <LinkButton onPointerDown={(event) => event.stopPropagation()} onClick={props.onRetry}>
          <Trans comment="Button at the sentence that a picture or a page of a PDF cannot be shown: loads it once more">
            Erneut laden
          </Trans>
        </LinkButton>
      )}
    </div>
  );
}

/** The name of the picture for screen readers. */
function usePictureName({ sourceKind, fileName }: ScanPagePictureProps["scan"]): string {
  const { t } = useLingui();
  if (sourceKind !== "diary") return fileName;
  return t({
    comment: "Name of the picture of a scanned diary page for screen readers; {fileName} is the scan's file name",
    message: `Scan ${fileName}`,
  });
}
