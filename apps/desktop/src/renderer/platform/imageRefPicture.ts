/**
 * The picture of an image of the session transcript as JPEG: a photo, a scan or the part of it a diary entry's frame
 * encloses, also from a page of a PDF. The preview needs it for the pictures inside the embedded viewer, the export for
 * PDF pages, which FFmpeg cannot read (`packages/media/src/stills.ts` draws everything else there).
 */
import type { ImageRef } from "@feldspur/media";
import type { PaintPDFPage } from "./pdfPages.tsx";

/** What `renderImageRefJPEG` needs besides the image itself. */
export interface ImageRefPictureOptions {
  /** The original is a PDF: its page is drawn with `paintPDFPage`, not loaded from `mediaAddress`. */
  isPDF: boolean;
  /** Address of the image's original, from `useMediaAddress()`. */
  mediaAddress: string;
  /** Draws a page of a PDF, from `usePDFPagePainter()`. */
  paintPDFPage: PaintPDFPage;
  /** How many pixels wide the picture is at most; a smaller original is never enlarged. */
  maxWidthPx: number;
  /** Stops the drawing; the promise then rejects with the signal's reason. */
  signal?: AbortSignal;
}

/** The part of an image that is shown, in fractions of the whole. */
type ImagePart = Omit<NonNullable<ImageRef["diaryEntryFrame"]>, "scanPageIndex">;

/** An image or scan page that can be copied from, with its full size in pixels. */
interface LoadedPicture {
  image: CanvasImageSource;
  widthPx: number;
  heightPx: number;
}

const WHOLE_IMAGE: ImagePart = { x: 0, y: 0, width: 1, height: 1 };

/**
 * A PDF page is drawn at most this wide, about four times an A4 page at its own size: a small frame on it then stays
 * sharp enough to read, and the page does not take hundreds of megabytes.
 */
const MAX_PDF_PAGE_WIDTH_PX = 2400;

/** Quality of the JPEG, as in the pictures of the .docx: handwriting stays free of visible blocks. */
const JPEG_QUALITY = 0.88;

async function loadImage(mediaAddress: string): Promise<LoadedPicture> {
  const image = new Image();
  // Without it the canvas would count as filled from elsewhere, and no JPEG could be read from it.
  image.crossOrigin = "anonymous";
  image.src = mediaAddress;
  await image.decode();
  return { image, widthPx: image.naturalWidth, heightPx: image.naturalHeight };
}

async function drawPDFPage(
  imageRef: ImageRef,
  imagePart: ImagePart,
  { paintPDFPage, maxWidthPx }: ImageRefPictureOptions,
  signal: AbortSignal,
): Promise<LoadedPicture> {
  const canvas = document.createElement("canvas");
  const scanPageIndex = imageRef.diaryEntryFrame?.scanPageIndex ?? 0;
  // As wide that the part shown comes out `maxWidthPx` wide.
  const pageWidthPx = Math.min(MAX_PDF_PAGE_WIDTH_PX, Math.round(maxWidthPx / imagePart.width));
  await paintPDFPage(canvas, { sourceId: imageRef.sourceId, scanPageIndex }, pageWidthPx, signal);
  return { image: canvas, widthPx: canvas.width, heightPx: canvas.height };
}

/** Even, so the picture can also go into a video; never 0, however flat the frame is. */
const toEvenPx = (sizePx: number) => Math.max(2, Math.round(sizePx / 2) * 2);

/**
 * Draws an image of the session transcript (`ImageRef`) as JPEG: the whole photo or scan page, or the part its frame
 * encloses, on white where the original is transparent.
 *
 * @returns The bytes of the JPEG in a buffer of their own, so `bytes.buffer` can be handed over with `postMessage`.
 * @throws When the original cannot be read, is no picture Chromium knows (HEIC, TIFF), or the PDF has no such page.
 */
export async function renderImageRefJPEG(
  imageRef: ImageRef,
  options: ImageRefPictureOptions,
): Promise<Uint8Array<ArrayBuffer>> {
  const signal = options.signal ?? new AbortController().signal;
  signal.throwIfAborted();
  const imagePart: ImagePart = imageRef.diaryEntryFrame ?? WHOLE_IMAGE;
  const picture = options.isPDF
    ? await drawPDFPage(imageRef, imagePart, options, signal)
    : await loadImage(options.mediaAddress);
  signal.throwIfAborted();
  const partWidthPx = picture.widthPx * imagePart.width;
  const partHeightPx = picture.heightPx * imagePart.height;
  const scale = Math.min(1, options.maxWidthPx / partWidthPx);
  const canvas = new OffscreenCanvas(toEvenPx(partWidthPx * scale), toEvenPx(partHeightPx * scale));
  const context2D = canvas.getContext("2d")!;
  // “white” by name: the ground of a sheet of paper in a file, not a colour of the app's scheme.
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
  const jpegBlob = await canvas.convertToBlob({ type: "image/jpeg", quality: JPEG_QUALITY });
  signal.throwIfAborted();
  return new Uint8Array(await jpegBlob.arrayBuffer());
}
