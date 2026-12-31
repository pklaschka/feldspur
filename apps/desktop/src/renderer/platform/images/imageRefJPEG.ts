/**
 * The picture of an image of the session transcript as JPEG: a photo, a scan or the part of it a diary entry's frame
 * encloses, also from a page of a PDF. The preview needs it for the pictures inside the embedded viewer, the export for
 * PDF pages, which FFmpeg cannot read (`packages/media/src/montage/stills.ts` draws everything else there).
 */
import { roundToMultiple } from "@feldspur/core/round";
import { createBugError } from "@feldspur/core/errors";
import type { ImageRef } from "@feldspur/media";
import type { PaintPDFPage } from "./pdfPages.tsx";

/** What `renderImageRefJPEG` needs besides the image itself. */
export interface ImageRefJPEGOptions {
  /** The original is a PDF: its page is drawn with `paintPDFPage`, not loaded from `mediaAddress`. */
  isPDF: boolean;
  /** Address of the image's original, from `useMediaAddress()`. */
  mediaAddress: string;
  /** Draws a page of a PDF, from `usePDFPagePainter()`. */
  paintPDFPage: PaintPDFPage;
  /** How many pixels wide the picture is at most; a smaller original is never enlarged. */
  maxWidthPx: number;
  /** Stops the drawing; the promise then rejects with the signal's reason. */
  abortSignal?: AbortSignal;
  /**
   * How long the drawing may take once it is this picture's turn; the promise then rejects with a `TimeoutError`.
   * Missing: as long as it takes.
   */
  timeLimitDurationMs?: number;
}

/** The part of an image that is shown, in fractions of the whole. */
type ImagePart = Omit<NonNullable<ImageRef["diaryEntryFrame"]>, "scanPageIndex">;

/** An image or scan page that can be copied from, with its full size in pixels. */
interface LoadedPicture {
  image: CanvasImageSource;
  widthPx: number;
  heightPx: number;
  /** Gives its memory back at once: a photo of 50 megapixels takes 200 MB. */
  release: () => void;
}

const WHOLE_IMAGE: ImagePart = { x: 0, y: 0, width: 1, height: 1 };

/**
 * A PDF page is drawn at most this wide, about four times an A4 page at its own size: a small frame on it then stays
 * sharp enough to read, and the page does not take hundreds of megabytes.
 */
const MAX_PDF_PAGE_WIDTH_PX = 2400;

/** Quality of the JPEG, as in the pictures of the .docx: handwriting stays free of visible blocks. */
const JPEG_QUALITY = 0.88;

/**
 * How many pictures are drawn at once: many come into sight together (a jump in the text), and each is held whole while
 * it is drawn.
 */
const MAX_PICTURES_AT_ONCE = 2;

const waitingPictures: (() => void)[] = [];

let runningPictureCount = 0;

/**
 * Draws an image of the session transcript (`ImageRef`) as JPEG: the whole photo or scan page, or the part its frame
 * encloses, on white where the original is transparent. Only a few are drawn at once, the others wait for their turn.
 *
 * @returns The bytes of the JPEG in a buffer of their own, so `bytes.buffer` can be handed over with `postMessage`.
 * @throws When the original cannot be read, is no picture Chromium knows (HEIC, TIFF), or the PDF has no such page.
 */
export function renderImageRefJPEG(imageRef: ImageRef, options: ImageRefJPEGOptions): Promise<Uint8Array<ArrayBuffer>> {
  return runWhenItsTurn(() => {
    const endSignals = [
      ...(options.abortSignal ? [options.abortSignal] : []),
      ...(options.timeLimitDurationMs === undefined ? [] : [AbortSignal.timeout(options.timeLimitDurationMs)]),
    ];
    const signal = AbortSignal.any(endSignals);
    // Decoding a photo, writing the JPEG and opening a PDF do not listen to a signal: whoever waits is told at once,
    // and the next picture gets its turn, even if one of them never came back.
    return Promise.race([rejectWhenAborted(signal), drawImageRefJPEG(imageRef, options, signal)]);
  });
}

/**
 * Runs `drawPicture` as soon as fewer than `MAX_PICTURES_AT_ONCE` are being drawn, in the order they were asked for.
 */
async function runWhenItsTurn<Result>(drawPicture: () => Promise<Result>): Promise<Result> {
  if (runningPictureCount < MAX_PICTURES_AT_ONCE) runningPictureCount++;
  // Whoever is through hands its turn on, so the count stays as it is.
  else await new Promise<void>((resolve) => waitingPictures.push(resolve));
  try {
    return await drawPicture();
  } finally {
    const letNextStart = waitingPictures.shift();
    if (letNextStart) letNextStart();
    else runningPictureCount--;
  }
}

/** Never resolves; rejects with the signal's reason as soon as it is aborted. */
function rejectWhenAborted(signal: AbortSignal): Promise<never> {
  return new Promise((_, reject) => {
    if (signal.aborted) reject(signal.reason);
    else signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  });
}

/** Does what `renderImageRefJPEG` says, once it is this picture's turn. */
async function drawImageRefJPEG(
  imageRef: ImageRef,
  options: ImageRefJPEGOptions,
  signal: AbortSignal,
): Promise<Uint8Array<ArrayBuffer>> {
  signal.throwIfAborted();
  const imagePart: ImagePart = imageRef.diaryEntryFrame ?? WHOLE_IMAGE;
  const picture = options.isPDF
    ? await drawPDFPage(imageRef, imagePart, options, signal)
    : await loadImage(options.mediaAddress, signal);
  let canvas: OffscreenCanvas;
  try {
    signal.throwIfAborted();
    canvas = copyImagePart(picture, imagePart, options.maxWidthPx);
  } finally {
    picture.release();
  }
  const jpegBlob = await canvas.convertToBlob({ type: "image/jpeg", quality: JPEG_QUALITY });
  signal.throwIfAborted();
  return new Uint8Array(await jpegBlob.arrayBuffer());
}

/**
 * Loads a photo or an image scan, upright as its EXIF data say. As a bitmap and not through an `<img>`: Chromium keeps
 * whatever an `<img>` has loaded, decoded in memory and the file on disk, until it tidies up by itself.
 */
async function loadImage(mediaAddress: string, signal: AbortSignal): Promise<LoadedPicture> {
  const response = await fetch(mediaAddress, { signal });
  if (!response.ok) throw createBugError("renderer/platform", `the original answers with status ${response.status}`);
  const bitmap = await createImageBitmap(await response.blob());
  return { image: bitmap, widthPx: bitmap.width, heightPx: bitmap.height, release: () => bitmap.close() };
}

async function drawPDFPage(
  imageRef: ImageRef,
  imagePart: ImagePart,
  { paintPDFPage, maxWidthPx }: ImageRefJPEGOptions,
  signal: AbortSignal,
): Promise<LoadedPicture> {
  const canvas = document.createElement("canvas");
  const scanPageIndex = imageRef.diaryEntryFrame?.scanPageIndex ?? 0;
  // As wide that the part shown comes out `maxWidthPx` wide.
  const pageWidthPx = Math.min(MAX_PDF_PAGE_WIDTH_PX, Math.round(maxWidthPx / imagePart.width));
  await paintPDFPage(canvas, { sourceId: imageRef.sourceId, scanPageIndex }, pageWidthPx, signal);
  return {
    image: canvas,
    widthPx: canvas.width,
    heightPx: canvas.height,
    release: () => Object.assign(canvas, { width: 0, height: 0 }),
  };
}

/** Copies a part of a picture onto a canvas of its own, on white, at most `maxWidthPx` wide. */
function copyImagePart(picture: LoadedPicture, imagePart: ImagePart, maxWidthPx: number): OffscreenCanvas {
  const partWidthPx = picture.widthPx * imagePart.width;
  const partHeightPx = picture.heightPx * imagePart.height;
  const scale = Math.min(1, maxWidthPx / partWidthPx);
  const canvas = new OffscreenCanvas(toEvenPx(partWidthPx * scale), toEvenPx(partHeightPx * scale));
  const context2D = canvas.getContext("2d")!;
  // “white” by name: the ground of a sheet of paper in a file, not a color of the app's scheme.
  context2D.fillStyle = "white";
  context2D.fillRect(0, 0, canvas.width, canvas.height);
  context2D.drawImage(
    picture.image,
    picture.widthPx * imagePart.x,
    picture.heightPx * imagePart.y,
    partWidthPx,
    partHeightPx,
    0,
    0,
    canvas.width,
    canvas.height,
  );
  return canvas;
}

/** Even, so the picture can also go into a video; never 0, however flat the frame is. */
function toEvenPx(sizePx: number) {
  return Math.max(2, roundToMultiple(sizePx, 2));
}
