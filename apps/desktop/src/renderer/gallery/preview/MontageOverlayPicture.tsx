import type { OverlayFrame, OverlayHeader } from "@feldspur/media";
import { DEFAULT_FORMAT, getWidthFor } from "@feldspur/media/layout";
import { useEffect, useRef } from "react";
import { renderMontageOverlayPNGs } from "../../montage/index.ts";
import styles from "./MontageOverlayPicture.module.css";

/**
 * The overlay of the montage video for one moment, on a dark ground in place of the video: drawn through the same
 * function the export asks, and shown at the size of the video, narrower where the page is.
 *
 * @param props.frameHeight Height of the video in pixels, one of `RESOLUTIONS`.
 */
export function MontageOverlayPicture(props: {
  overlayHeader: OverlayHeader;
  overlayFrame: OverlayFrame;
  frameHeight: number;
}) {
  const { overlayHeader, overlayFrame, frameHeight } = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Syncs the canvas with the moment and the size: the PNG comes later, as drawing it waits for the typeface.
  useEffect(() => {
    let isOutdated = false;
    const showPicture = async () => {
      const montageFormat = { ...DEFAULT_FORMAT, height: frameHeight };
      const [overlayPNG] = await renderMontageOverlayPNGs(overlayHeader, [overlayFrame], montageFormat);
      const picture = await createImageBitmap(new Blob([new Uint8Array(overlayPNG!)], { type: "image/png" }));
      if (!isOutdated) canvasRef.current?.getContext("2d")?.drawImage(picture, 0, 0);
      picture.close();
    };
    void showPicture();
    return () => {
      isOutdated = true;
    };
  }, [overlayHeader, overlayFrame, frameHeight]);
  return (
    <canvas
      ref={canvasRef}
      className={styles.montageOverlayPicture}
      width={getWidthFor(frameHeight)}
      height={frameHeight}
    >
      Einblendung des Montagevideos
    </canvas>
  );
}
