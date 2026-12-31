/**
 * Magnifier (= „Lupe“): a round lens over a picture that shows the spot under the pointer larger. For scans in the
 * task “Tagebuch” and for a picture in the lightbox (`Lightbox`).
 */
import { useEffect, useRef } from "react";
import { getLastPointerClientPoint, type PointerClientPoint } from "./lastPointerClientPoint.ts";
import styles from "./Magnifier.module.css";

/** Properties of `Magnifier`. */
export interface MagnifierProps {
  /**
   * Finds the element to magnify (an `<img>`, a `<canvas>` or a `<video>`); asked at every drawing, so a picture
   * drawn anew (a PDF page at another resolution) is taken as it is. `null` while there is none.
   */
  getMagnifiedElement: () => MagnifiedElement | null;
  /**
   * The spot the keyboard is at on the picture (such as a frame whose flag shows the keyboard's focus), where the lens
   * stands while the pointer is not over the picture. `null` (default) where the keyboard is at no spot of the
   * picture: without the pointer over the picture there is no lens then.
   */
  keyboardPoint?: MagnifierPoint | null;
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

/** How many times larger the lens shows where the caller names no `magnification`. */
const DEFAULT_MAGNIFICATION = 2;

/** Clockwise, as CSS turns a picture: one degree. */
const DEGREE_RADIANS = Math.PI / 180;

/**
 * A round lens that shows the spot of a picture under the pointer twice as large (`magnification`). Put it as the last
 * child of the element that covers the shown picture exactly (positioned, the lens lies over it): it follows the
 * pointer over that element by itself, without drawing React anew. It is there at once where the pointer already
 * stands over the picture, goes when the pointer leaves the picture, and comes back where the pointer enters again.
 * Without the pointer over the picture there is no lens, unless the keyboard is at a spot of the picture
 * (`keyboardPoint`): the lens then stands there, from the moment the keyboard gets there until the pointer moves over
 * the picture. Nothing in it can be clicked; the pointer goes through it to the picture. Only for the eye: screen
 * readers have the picture itself. Mount it only while it is switched on.
 */
export function Magnifier(props: MagnifierProps) {
  const { getMagnifiedElement } = props;
  const rotationDegrees = props.rotationDegrees ?? 0;
  const magnification = props.magnification ?? DEFAULT_MAGNIFICATION;
  const lens = useRef<HTMLCanvasElement>(null);
  const keyboardX = props.keyboardPoint?.x ?? null;
  const keyboardY = props.keyboardPoint?.y ?? null;
  // Which of the two moved last and so has the lens, kept while the lens is drawn anew for another picture or turn.
  const isLensAtKeyboardPoint = useRef(false);
  const knownKeyboardPointKey = useRef<string | null>(null);
  // Syncs the lens with the pointer and the keyboard's spot on the shown area: it follows the pointer over the picture
  // (from where the pointer already stands), stands at `keyboardPoint` once that has moved, hides without either, and
  // is drawn anew when the picture (watched in the shown area), its place, its turn or the magnification changes.
  useEffect(() => {
    const lensCanvas = lens.current!;
    const shownArea = lensCanvas.parentElement!;
    const lensPainter = createLensPainter(lensCanvas, getMagnifiedElement, rotationDegrees, magnification);
    const showAt = lensPainter.showAt;
    const keyboardPoint = keyboardX === null || keyboardY === null ? null : { x: keyboardX, y: keyboardY };
    const keyboardPointKey = keyboardPoint && `${keyboardPoint.x} ${keyboardPoint.y}`;
    if (keyboardPointKey !== knownKeyboardPointKey.current) {
      knownKeyboardPointKey.current = keyboardPointKey;
      isLensAtKeyboardPoint.current = keyboardPoint !== null;
    }
    // Where the lens belongs without a new move: at the keyboard's spot if that moved last, else under the pointer as
    // it stands, which may have come over the picture or left it without moving (the page scrolled, the picture
    // changed its size).
    const showWhereItBelongs = () => {
      const standingPointerPoint = isLensAtKeyboardPoint.current ? null : getStandingPointerPoint(shownArea);
      showAt(standingPointerPoint ?? keyboardPoint);
    };
    const followPointer = (event: PointerEvent) => {
      isLensAtKeyboardPoint.current = false;
      showAt(getPointOnShownArea(shownArea, event));
    };
    const leaveWithPointer = () => {
      isLensAtKeyboardPoint.current = keyboardPoint !== null;
      showAt(keyboardPoint);
    };
    shownArea.addEventListener("pointermove", followPointer);
    shownArea.addEventListener("pointerleave", leaveWithPointer);
    document.addEventListener("scroll", showWhereItBelongs, { capture: true, passive: true });
    // Another picture in the place of the one before is shown at the same point, a PDF page as soon as it is drawn;
    // where the picture goes (it could not be loaded), the lens goes with it. The lens's own size is no change of the
    // picture.
    const pictureObserver = new MutationObserver((mutations) => {
      if (mutations.some((mutation) => mutation.target !== lensCanvas)) showWhereItBelongs();
    });
    pictureObserver.observe(shownArea, { childList: true, subtree: true, attributeFilter: ["width", "height"] });
    // The picture's place changes its size with another picture and with the window; the pointer stands elsewhere on it
    // then, or beside it.
    const sizeObserver = new ResizeObserver(showWhereItBelongs);
    sizeObserver.observe(shownArea);
    showWhereItBelongs();
    return () => {
      sizeObserver.disconnect();
      pictureObserver.disconnect();
      document.removeEventListener("scroll", showWhereItBelongs, { capture: true });
      shownArea.removeEventListener("pointermove", followPointer);
      shownArea.removeEventListener("pointerleave", leaveWithPointer);
      lensPainter.stop();
    };
  }, [getMagnifiedElement, keyboardX, keyboardY, rotationDegrees, magnification]);
  return <canvas ref={lens} className={styles.magnifier} aria-hidden="true" hidden />;
}

/**
 * Draws the lens of one picture, turn and magnification, wherever it is asked to stand.
 *
 * @returns `showAt`, which puts the lens at a point of the shown area and draws it, or hides it for `null` and while
 *   there is no picture; and `stop`, to be called when the lens goes.
 */
function createLensPainter(
  lensCanvas: HTMLCanvasElement,
  getMagnifiedElement: () => MagnifiedElement | null,
  rotationDegrees: number,
  magnification: number,
) {
  const shownArea = lensCanvas.parentElement!;
  // A picture still loading is drawn once it is there, at the last point asked for: one listener, however often the
  // pointer moves meanwhile, and none left behind once the lens goes.
  let pointWhileLoading: MagnifierPoint | null = null;
  let loadingPicture: HTMLImageElement | null = null;
  const onPictureLoad = () => {
    loadingPicture = null;
    showAt(pointWhileLoading);
  };
  const showAt = (point: MagnifierPoint | null) => {
    const element = getMagnifiedElement();
    // Hidden, a picture that loads later must not bring the lens back.
    pointWhileLoading = point;
    if (!point || !element) {
      lensCanvas.hidden = true;
      return;
    }
    if (element instanceof HTMLImageElement && !element.complete && loadingPicture !== element) {
      loadingPicture?.removeEventListener("load", onPictureLoad);
      loadingPicture = element;
      element.addEventListener("load", onPictureLoad, { once: true });
    }
    lensCanvas.hidden = false;
    lensCanvas.style.setProperty("--lens-x", `${point.x * 100}%`);
    lensCanvas.style.setProperty("--lens-y", `${point.y * 100}%`);
    drawLens(lensCanvas, shownArea, element, point, rotationDegrees, magnification);
  };
  return { showAt, stop: () => loadingPicture?.removeEventListener("load", onPictureLoad) };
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
 * Where the pointer stands on the shown area although it has not moved just now, by where it was last seen in the
 * window (`getLastPointerClientPoint`).
 *
 * @returns `null` while the pointer is not over the shown area: elsewhere, outside the window, or over something that
 *   covers the area there.
 */
function getStandingPointerPoint(shownArea: Element): MagnifierPoint | null {
  const pointerClientPoint = getLastPointerClientPoint();
  if (!pointerClientPoint) return null;
  const elementUnderPointer = document.elementFromPoint(pointerClientPoint.clientX, pointerClientPoint.clientY);
  if (!elementUnderPointer || !shownArea.contains(elementUnderPointer)) return null;
  return getPointOnShownArea(shownArea, pointerClientPoint);
}

/**
 * Which point of the shown area a spot in the window is, kept within the area: a pointer that draws on beyond the
 * picture's edge (a frame) has the lens at that edge.
 *
 * @returns `null` while the area has no size.
 */
function getPointOnShownArea(shownArea: Element, pointerClientPoint: PointerClientPoint): MagnifierPoint | null {
  const bounds = shownArea.getBoundingClientRect();
  if (bounds.width === 0 || bounds.height === 0) return null;
  return {
    x: clampToPicture((pointerClientPoint.clientX - bounds.left) / bounds.width),
    y: clampToPicture((pointerClientPoint.clientY - bounds.top) / bounds.height),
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
