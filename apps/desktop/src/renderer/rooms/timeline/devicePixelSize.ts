/**
 * The size of an element in device pixels, for a canvas that is drawn as sharp as the screen shows it: a canvas
 * stretched from fewer pixels than it covers looks coarse.
 */

/** Width and height of an element's inside, in device pixels (CSS pixels times the screen's pixel ratio). */
export interface DevicePixelSize {
  widthPx: number;
  heightPx: number;
}

/**
 * Reports the size of an element's inside in device pixels: once at the call, then whenever it changes (the window
 * is resized, or moved to a screen with another pixel ratio).
 *
 * @param onSizeChange Takes the size; both numbers are 0 for an element that is not laid out.
 * @returns Ends the reporting.
 */
export function observeDevicePixelSize(element: Element, onSizeChange: (size: DevicePixelSize) => void): () => void {
  const reportSize = () =>
    onSizeChange({
      widthPx: Math.round(element.clientWidth * devicePixelRatio),
      heightPx: Math.round(element.clientHeight * devicePixelRatio),
    });
  reportSize();
  // Watching the box in device pixels also reports a move to a screen with another pixel ratio, where the size in CSS
  // pixels stays. The size itself is reckoned from CSS pixels: it may be a pixel off, which a picture that is
  // stretched to its place does not show, and it also holds where the pixel ratio is only emulated.
  const resizeObserver = new ResizeObserver(reportSize);
  resizeObserver.observe(element, { box: "device-pixel-content-box" });
  return () => resizeObserver.disconnect();
}
