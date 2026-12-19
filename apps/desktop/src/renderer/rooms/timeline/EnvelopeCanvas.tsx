import { memo, useEffect, useRef } from "react";
import { getEnvelopeShape, type Envelope } from "./envelope.ts";
import styles from "./EnvelopeCanvas.module.css";

/** The canvas is drawn at most this many pixels wide; the browser stretches it to the length of the recording. */
const MAX_WIDTH_PX = 320;
/**
 * Height of the drawing in pixels. The style sheet shows it about 18 CSS pixels high (bar minus label); twice that and
 * a little more keeps the curve sharp on a screen with two device pixels to the CSS pixel, too.
 */
const HEIGHT_PX = 40;
/** Matches when the window is dark; the colour of the kind differs between light and dark. */
const DARK_SCHEME_QUERY = "(prefers-color-scheme: dark)";

/**
 * The envelope of a recording, behind its label: how loud it is over its length, as a filled curve in the colour of
 * its kind. Drawn once at a fixed size and stretched by the style sheet to the length of the bar, so zooming draws
 * nothing anew; a switch between light and dark paints it again in the new colour. Shows nothing for an empty
 * envelope. The curve is a picture of the sound only; what it shows is not said to screen readers.
 */
export const EnvelopeCanvas = memo(function EnvelopeCanvas({ envelope }: { envelope: Envelope }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const envelopeShape = getEnvelopeShape(envelope.loudnessValues, MAX_WIDTH_PX);
  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    const paint = () => {
      context.clearRect(0, 0, element.width, element.height);
      // The colour of the kind, as the bar's text has it: a canvas cannot read a CSS variable by itself.
      context.fillStyle = getComputedStyle(element).color;
      envelopeShape.forEach((loudnessFraction, xPx) => {
        const barHeightPx = Math.max(1, Math.round(loudnessFraction * HEIGHT_PX));
        context.fillRect(xPx, HEIGHT_PX - barHeightPx, 1, barHeightPx);
      });
    };
    paint();
    // The canvas keeps the colour it was painted in. One listener per drawn envelope, so one per analysed recording.
    const listening = new AbortController();
    matchMedia(DARK_SCHEME_QUERY).addEventListener("change", paint, { signal: listening.signal });
    return () => listening.abort();
  }, [envelopeShape]);
  if (envelopeShape.length === 0) return null;
  return (
    <canvas
      ref={canvas}
      className={styles.envelopeCanvas}
      width={envelopeShape.length}
      height={HEIGHT_PX}
      aria-hidden="true"
    />
  );
});
