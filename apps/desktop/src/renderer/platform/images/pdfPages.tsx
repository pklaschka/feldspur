/**
 * Where the UI gets the picture of a page of a PDF from (a diary scan as PDF, “Scanseite”). In the app pdf.js draws
 * it from the original the main process serves (`getMediaUrl`); the state gallery and tests have neither file nor
 * worker and put a stand-in there instead. pdf.js is loaded only when the first PDF page is drawn.
 */
import { createContext, use } from "react";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { getMediaUrl } from "../../../shared/api/index.ts";

/**
 * Draws one page of a PDF onto a canvas, upright as the file holds it, and sets the canvas's size to the picture's
 * (so `canvas.width / canvas.height` is the page's aspect ratio afterwards).
 *
 * @param widthPx How many device pixels wide the picture should be; the painter may stay below it for a huge page.
 * @param signal Aborts the drawing; the promise then rejects with the signal's reason and the canvas stays as it was.
 */
export type PaintPDFPage = (
  canvas: HTMLCanvasElement,
  pdfPage: PDFPage,
  widthPx: number,
  signal: AbortSignal,
) => Promise<void>;

/** One page of a PDF source. */
interface PDFPage {
  /** The source (a diary scan) whose original is the PDF. */
  sourceId: string;
  /** Which page of the PDF, counted from 0. */
  scanPageIndex: number;
}

type PDFJS = typeof import("pdfjs-dist");
type PDFDocument = Awaited<ReturnType<PDFJS["getDocument"]>["promise"]>;

/**
 * Upper limit for the pixels of one drawn page (about 4096 × 4096): larger canvases cost much memory and may stay
 * white.
 */
const MAX_PICTURE_PIXELS = 16_777_216;

/** The opened PDFs by source: each is opened once while the UI runs; a failure is not remembered. */
const pdfDocuments = new Map<string, Promise<PDFDocument>>();

let pdfJSPromise: Promise<PDFJS> | null = null;

/**
 * Replaces how pages of PDFs are drawn for everything below: wrap it around a view that runs without the main process
 * (the state gallery, tests), with a function that paints a stand-in. The app needs no provider.
 */
export const PDFPagePainterProvider = createContext<PaintPDFPage>(paintPDFPageWithPDFJS);

/** The function that draws a page of a PDF source onto a canvas (`PaintPDFPage`). */
export function usePDFPagePainter(): PaintPDFPage {
  return use(PDFPagePainterProvider);
}

/** Draws a PDF page with pdf.js from the source's original: what `PDFPagePainterProvider` holds in the app. */
async function paintPDFPageWithPDFJS(
  canvas: HTMLCanvasElement,
  pdfPage: PDFPage,
  widthPx: number,
  signal: AbortSignal,
): Promise<void> {
  const pdfDocument = await loadPDFDocument(pdfPage.sourceId);
  const page = await pdfDocument.getPage(pdfPage.scanPageIndex + 1);
  signal.throwIfAborted();
  const pageSize = page.getViewport({ scale: 1 });
  const scale = Math.min(widthPx / pageSize.width, Math.sqrt(MAX_PICTURE_PIXELS / (pageSize.width * pageSize.height)));
  const viewport = page.getViewport({ scale });
  // Drawn onto a canvas of its own and taken over when done: the page would be blank meanwhile otherwise.
  const draft = document.createElement("canvas");
  draft.width = Math.round(viewport.width);
  draft.height = Math.round(viewport.height);
  const renderTask = page.render({ canvas: draft, viewport });
  const cancelRender = () => renderTask.cancel();
  signal.addEventListener("abort", cancelRender);
  try {
    await renderTask.promise;
  } finally {
    signal.removeEventListener("abort", cancelRender);
  }
  signal.throwIfAborted();
  canvas.width = draft.width;
  canvas.height = draft.height;
  canvas.getContext("2d")?.drawImage(draft, 0, 0);
}

function loadPDFDocument(sourceId: string): Promise<PDFDocument> {
  let pdfDocument = pdfDocuments.get(sourceId);
  if (!pdfDocument) {
    pdfDocument = loadPDFJS().then((pdfJS) => pdfJS.getDocument({ url: getMediaUrl(sourceId) }).promise);
    pdfDocument.catch(() => pdfDocuments.delete(sourceId));
    pdfDocuments.set(sourceId, pdfDocument);
  }
  return pdfDocument;
}

/** pdf.js with its worker set, loaded once and only when a PDF is shown. */
function loadPDFJS(): Promise<PDFJS> {
  pdfJSPromise ??= import("pdfjs-dist").then((pdfJS) => {
    pdfJS.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    return pdfJS;
  });
  return pdfJSPromise;
}
