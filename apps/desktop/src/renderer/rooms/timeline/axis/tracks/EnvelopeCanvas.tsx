import { memo } from "react";
import { usePaintedCanvas } from "../../../../ui/index.ts";
import { getEnvelopeShape, type Envelope } from "../../../../session/index.ts";
import styles from "./EnvelopeCanvas.module.css";

/** The canvas is drawn at most this many pixels wide; the browser stretches it to the length of the recording. */
const MAX_WIDTH_PX = 320;
/**
 * Height of the drawing in pixels. The style sheet shows it about 18 CSS pixels high (bar minus label); twice that and
 * a little more keeps the curve sharp on a screen with two device pixels to the CSS pixel, too.
 */
const HEIGHT_PX = 40;

/**
 * The envelope of a recording, behind its label: how loud it is over its length, as a filled curve in the color of
 * its kind. Drawn once at a fixed size and stretched by the style sheet to the length of the bar, so zooming draws
 * nothing anew; a switch between light and dark paints it again in the new color. Shows nothing for an empty
 * envelope. The curve is a picture of the sound only; what it shows is not said to screen readers.
 */
export const EnvelopeCanvas = memo(function EnvelopeCanvas({ envelope }: { envelope: Envelope }) {
  const envelopeShape = getEnvelopeShape(envelope.loudnessValues, MAX_WIDTH_PX);
  const canvasRef = usePaintedCanvas((canvasElement, renderingContext) =>
    paintEnvelopeShape(canvasElement, renderingContext, envelopeShape),
  );
  if (envelopeShape.length === 0) return null;
  return (
    <canvas
      ref={canvasRef}
      className={styles.envelopeCanvas}
      width={envelopeShape.length}
      height={HEIGHT_PX}
      aria-hidden="true"
    />
  );
});

/** Paints one column per value of the shape, standing on the lower edge, in the canvas's text color. */
function paintEnvelopeShape(
  canvasElement: HTMLCanvasElement,
  renderingContext: CanvasRenderingContext2D,
  envelopeShape: readonly number[],
): void {
  renderingContext.clearRect(0, 0, canvasElement.width, canvasElement.height);
  renderingContext.fillStyle = getComputedStyle(canvasElement).color;
  envelopeShape.forEach((loudnessFraction, xPx) => {
    const barHeightPx = Math.max(1, Math.round(loudnessFraction * HEIGHT_PX));
    renderingContext.fillRect(xPx, HEIGHT_PX - barHeightPx, 1, barHeightPx);
  });
}
