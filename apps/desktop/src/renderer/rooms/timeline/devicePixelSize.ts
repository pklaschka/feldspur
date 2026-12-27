/**
 * The size of an element in device pixels, for a canvas that is drawn as sharp as the screen shows it: a canvas
 * stretched from another number of pixels than it covers looks coarse.
 */

/** Width and height of an element's inside, in device pixels (CSS pixels times the screen's pixel ratio). */
export interface DevicePixelSize {
  widthPx: number;
  heightPx: number;
  /** Device pixels per CSS pixel. */
  pixelRatio: number;
}

/**
 * Reports the size of an element's inside in device pixels: once at the call, then whenever it changes (the window
 * is resized, or moved to a screen with another pixel ratio).
 *
 * @param onSizeChange Takes the size; width and height are 0 for an element that is not laid out.
 * @returns Ends the reporting.
 */
export function observeDevicePixelSize(element: Element, onSizeChange: (size: DevicePixelSize) => void): () => void {
  const reportSize = () =>
    onSizeChange({
      widthPx: Math.round(element.clientWidth * devicePixelRatio),
      heightPx: Math.round(element.clientHeight * devicePixelRatio),
      pixelRatio: devicePixelRatio,
    });
  reportSize();
  // Watching the box in device pixels also reports a move to a screen with another pixel ratio, where the size in CSS
  // pixels stays. The size itself is reckoned from CSS pixels: it may be a pixel off, which nobody sees in a picture
  // that is laid out at just this size, and it also holds where the pixel ratio is only emulated.
  const resizeObserver = new ResizeObserver(reportSize);
  resizeObserver.observe(element, { box: "device-pixel-content-box" });
  return () => resizeObserver.disconnect();
}
