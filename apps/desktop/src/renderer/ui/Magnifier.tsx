/**
 * Magnifier (= „Lupe“): a round lens over a picture that shows the spot under the pointer larger. For scans in the
 * task “Tagebuch”, and meant for photos as well (a picture opened large).
 */
import { useEffect, useRef } from "react";
import styles from "./Magnifier.module.css";

/** Properties of `Magnifier`. */
export interface MagnifierProps {
  /**
   * Finds the element to magnify (an `<img>`, a `<canvas>` or a `<video>`); asked at every drawing, so a picture
   * drawn anew (a PDF page at another resolution) is taken as it is. `null` while there is none.
   */
  getMagnifiedElement: () => MagnifiedElement | null;
  /**
   * Where the lens stands while the pointer is not over the picture: the spot the keyboard is at (the frame with the
   * focus), else the spot worked on. `null` hides the lens until the pointer comes.
   */
  restingPoint: MagnifierPoint | null;
  /**
   * Whether the lens stays where the pointer left the picture (at the picture's edge) instead of going back to
   * `restingPoint`: for a picture looked at as a whole, where no spot is worked on that the lens could return to.
   * `restingPoint` then only says where the lens stands before the pointer has come.
   */
  staysWherePointerLeft?: boolean;
  /** How the picture is turned in its place, in degrees clockwise as CSS turns it: 0, 90, 180 or 270. */
  rotationDegrees?: number;
  /** How many times larger the lens shows; 2 by default. */
  magnification?: number;
}

/** A point on the picture as shown: fractions of its width (`x`) and height (`y`), 0 … 1 from the top left. */
interface MagnifierPoint {
  x: number;
  y: number;
}

/** What the lens can copy from: a picture, a drawn canvas or a video frame. */
type MagnifiedElement = HTMLImageElement | HTMLCanvasElement | HTMLVideoElement;

/** Clockwise, as CSS turns a picture: one degree. */
const DEGREE_RADIANS = Math.PI / 180;

/**
 * A round lens that shows the spot of a picture under the pointer twice as large (`magnification`). Put it as the last
 * child of the element that covers the shown picture exactly (positioned, the lens lies over it): it follows the
 * pointer over that element by itself, without drawing React anew. While the pointer is elsewhere, it stands at
 * `restingPoint`, which the caller sets to the spot the keyboard is at; with `null` it hides. With
 * `staysWherePointerLeft` it stays at the edge the pointer left the picture by instead. Nothing in it can be
 * clicked; the pointer goes through it to the picture. Only for the eye: screen readers have the picture itself.
 * Mount it only while it is switched on.
 */
export function Magnifier(props: MagnifierProps) {
  const { getMagnifiedElement, restingPoint, staysWherePointerLeft } = props;
  const rotationDegrees = props.rotationDegrees ?? 0;
  const magnification = props.magnification ?? 2;
  const lens = useRef<HTMLCanvasElement>(null);
  // Where the pointer was last over the picture, kept while the lens is drawn anew for another picture or turn.
  const lastPointerPoint = useRef<MagnifierPoint | null>(null);
  const restingX = restingPoint?.x ?? null;
  const restingY = restingPoint?.y ?? null;
  // Syncs the lens with the pointer over the shown area: it follows the pointer, rests at `restingPoint` without it,
  // and is drawn anew when the picture (watched in the shown area), its turn or the magnification changes.
  useEffect(() => {
    const lensCanvas = lens.current!;
    const shownArea = lensCanvas.parentElement!;
    // A picture still loading is drawn once it is there, at the last point asked for: one listener, however often the
    // pointer moves meanwhile, and none left behind once the lens goes.
    let pointWhileLoading: MagnifierPoint | null = null;
    let loadingPicture: HTMLImageElement | null = null;
    const onPictureLoad = () => {
      loadingPicture = null;
      showAt(pointWhileLoading);
    };
    let shownPoint: MagnifierPoint | null = null;
    const showAt = (point: MagnifierPoint | null) => {
      shownPoint = point;
      const element = getMagnifiedElement();
      if (!point || !element) {
        lensCanvas.hidden = true;
        return;
      }
      if (element instanceof HTMLImageElement && !element.complete) {
        pointWhileLoading = point;
        if (loadingPicture !== element) {
          loadingPicture?.removeEventListener("load", onPictureLoad);
          loadingPicture = element;
          element.addEventListener("load", onPictureLoad, { once: true });
        }
      }
      lensCanvas.hidden = false;
      lensCanvas.style.setProperty("--lens-x", `${point.x * 100}%`);
      lensCanvas.style.setProperty("--lens-y", `${point.y * 100}%`);
      drawLens(lensCanvas, shownArea, element, point, rotationDegrees, magnification);
    };
    const restingAt = restingX === null || restingY === null ? null : { x: restingX, y: restingY };
    // Over the picture the lens follows the pointer; once the pointer has left, it stays at that edge or rests.
    const followPointer = (event: PointerEvent) => {
      lastPointerPoint.current = getPointerPoint(shownArea, event) ?? lastPointerPoint.current;
      const staysAtPointer = event.type === "pointermove" || staysWherePointerLeft;
      showAt((staysAtPointer ? lastPointerPoint.current : null) ?? restingAt);
    };
    shownArea.addEventListener("pointermove", followPointer);
    shownArea.addEventListener("pointerleave", followPointer);
    // Another picture in the place of the one before is shown at the same point, a PDF page as soon as it is drawn;
    // where the picture goes (it could not be loaded), the lens goes with it. The lens's own size is no change of the
    // picture.
    const pictureObserver = new MutationObserver((mutations) => {
      if (mutations.some((mutation) => mutation.target !== lensCanvas)) showAt(shownPoint);
    });
    pictureObserver.observe(shownArea, { childList: true, subtree: true, attributeFilter: ["width", "height"] });
    showAt((staysWherePointerLeft ? lastPointerPoint.current : null) ?? restingAt);
    return () => {
      pictureObserver.disconnect();
      shownArea.removeEventListener("pointermove", followPointer);
      shownArea.removeEventListener("pointerleave", followPointer);
      loadingPicture?.removeEventListener("load", onPictureLoad);
    };
  }, [getMagnifiedElement, restingX, restingY, staysWherePointerLeft, rotationDegrees, magnification]);
  return <canvas ref={lens} className={styles.magnifier} aria-hidden="true" hidden />;
}

/**
 * Draws into the lens what lies around `point` of the shown area, `magnification` times larger: the element is drawn
 * as it is shown (turned), scaled so that the point lands in the middle of the lens.
 */
function drawLens(
  lensCanvas: HTMLCanvasElement,
  shownArea: Element,
  element: MagnifiedElement,
  point: MagnifierPoint,
  rotationDegrees: number,
  magnification: number,
): void {
  const context = lensCanvas.getContext("2d");
  const { width: shownWidth, height: shownHeight } = shownArea.getBoundingClientRect();
  const lensSizePx = lensCanvas.getBoundingClientRect().width;
  if (!context || lensSizePx === 0 || getNaturalSize(element).width === 0) return;
  const pixelRatio = window.devicePixelRatio || 1;
  lensCanvas.width = Math.round(lensSizePx * pixelRatio);
  lensCanvas.height = lensCanvas.width;
  // In the file's own direction, the picture is as wide as the shown area is high when it is turned sideways.
  const isTurnedSideways = rotationDegrees % 180 === 90;
  const fileWidth = isTurnedSideways ? shownHeight : shownWidth;
  const fileHeight = isTurnedSideways ? shownWidth : shownHeight;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.clearRect(0, 0, lensSizePx, lensSizePx);
  context.translate(lensSizePx / 2, lensSizePx / 2);
  context.scale(magnification, magnification);
  context.translate(-point.x * shownWidth, -point.y * shownHeight);
  context.translate(shownWidth / 2, shownHeight / 2);
  context.rotate(rotationDegrees * DEGREE_RADIANS);
  context.drawImage(element, -fileWidth / 2, -fileHeight / 2, fileWidth, fileHeight);
}

/**
 * Where the pointer is on the shown area, kept within it: a pointer that has just left is outside by a little, and the
 * lens then stays at the edge.
 *
 * @returns `null` while the area has no size.
 */
function getPointerPoint(shownArea: Element, event: PointerEvent): MagnifierPoint | null {
  const bounds = shownArea.getBoundingClientRect();
  if (bounds.width === 0 || bounds.height === 0) return null;
  return {
    x: clampToPicture((event.clientX - bounds.left) / bounds.width),
    y: clampToPicture((event.clientY - bounds.top) / bounds.height),
  };
}

/** A fraction of the picture's width or height, kept within the picture (0 … 1). */
function clampToPicture(pictureFraction: number): number {
  return Math.min(1, Math.max(0, pictureFraction));
}

/** The size of what the magnified element holds, as drawn into its place. */
function getNaturalSize(element: MagnifiedElement): { width: number; height: number } {
  if (element instanceof HTMLImageElement) return { width: element.naturalWidth, height: element.naturalHeight };
  if (element instanceof HTMLVideoElement) return { width: element.videoWidth, height: element.videoHeight };
  return { width: element.width, height: element.height };
}
