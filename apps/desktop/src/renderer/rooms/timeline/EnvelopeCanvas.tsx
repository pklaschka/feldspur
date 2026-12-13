import { memo, useEffect, useRef } from "react";
import { getEnvelopeColumns, type Envelope } from "./envelope.ts";
import styles from "./EnvelopeCanvas.module.css";

/** The canvas is drawn at most this many pixels wide; the browser stretches it to the length of the recording. */
const MAX_COLUMNS = 320;
/** Height of the drawing in pixels; the style sheet gives the height it is shown at. */
const HEIGHT_PX = 24;

/**
 * The envelope of a recording, behind its label: how loud it is over its length, as a filled curve in the colour of
 * its kind. Drawn once at a fixed size and stretched by the style sheet to the length of the bar, so zooming draws
 * nothing anew. The curve is a picture of the sound only; what it shows is not said to screen readers.
 */
export const EnvelopeCanvas = memo(function EnvelopeCanvas({ envelope }: { envelope: Envelope }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const columns = getEnvelopeColumns(envelope.data, MAX_COLUMNS);
  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    context.clearRect(0, 0, element.width, element.height);
    // The colour of the kind, as the bar's text has it: a canvas cannot read a CSS variable by itself.
    context.fillStyle = getComputedStyle(element).color;
    columns.forEach((loudnessShare, column) => {
      const columnHeightPx = Math.max(1, Math.round(loudnessShare * HEIGHT_PX));
      context.fillRect(column, HEIGHT_PX - columnHeightPx, 1, columnHeightPx);
    });
  }, [columns]);
  return (
    <canvas
      ref={canvas}
      className={styles.envelopeCanvas}
      width={columns.length}
      height={HEIGHT_PX}
      aria-hidden="true"
    />
  );
});
