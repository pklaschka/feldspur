import { useEffect, useRef, type RefObject } from "react";

/** Matches when the window is dark: for what takes its colours from the tokens but is not drawn by CSS. */
export const DARK_SCHEME_QUERY = "(prefers-color-scheme: dark)";

/**
 * Paints a `<canvas>`, and paints it again when `paint` changes or the window turns dark or light: a canvas keeps the
 * colour it was painted in and cannot read a CSS variable by itself. `paint` clears the canvas first and takes its
 * colour from the element (`getComputedStyle(canvasElement).color`), so the style sheet decides it.
 *
 * @param paint Must use everything the painting depends on, the size of the canvas too (a canvas that changes its size
 *   is empty): the React Compiler keeps the function the same until one of these values changes.
 * @returns The ref for the `<canvas>`.
 */
export function usePaintedCanvas(
  paint: (canvasElement: HTMLCanvasElement, renderingContext: CanvasRenderingContext2D) => void,
): RefObject<HTMLCanvasElement | null> {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Syncs the canvas, which React does not draw, with what it shows and with the colour scheme of the window.
  useEffect(() => {
    const canvasElement = canvasRef.current;
    const renderingContext = canvasElement?.getContext("2d");
    if (!canvasElement || !renderingContext) return;
    const paintCanvas = () => paint(canvasElement, renderingContext);
    paintCanvas();
    const listening = new AbortController();
    matchMedia(DARK_SCHEME_QUERY).addEventListener("change", paintCanvas, { signal: listening.signal });
    return () => listening.abort();
  }, [paint]);
  return canvasRef;
}
