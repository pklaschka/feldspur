/**
 * Where the UI gets the picture of a page of a PDF from (a diary scan as PDF, “Scanseite”). In the app pdf.js draws
 * it from the original the main process serves (`getMediaUrl`); the state gallery and tests have neither file nor
 * worker and put a stand-in there instead. pdf.js is loaded only when the first PDF page is drawn.
 */
import { createContext, use } from "react";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { getMediaUrl } from "../../shared/api.ts";

/** One page of a PDF source. */
export interface PdfPage {
  /** The source (a diary scan) whose original is the PDF. */
  sourceId: string;
  /** Which page of the PDF, counted from 0. */
  pageIndex: number;
}

/**
 * Draws one page of a PDF onto a canvas, upright as the file holds it, and sets the canvas's size to the picture's
 * (so `canvas.width / canvas.height` is the page's aspect ratio afterwards).
 *
 * @param widthPx How many device pixels wide the picture should be; the painter may stay below it for a huge page.
 * @param signal Aborts the drawing; the promise then rejects with the signal's reason and the canvas stays as it was.
 */
export type PaintPdfPage = (
  canvas: HTMLCanvasElement,
  pdfPage: PdfPage,
  widthPx: number,
  signal: AbortSignal,
) => Promise<void>;

/** Upper limit for the pixels of one drawn page (about 4096 × 4096): larger canvases cost much memory and may stay white. */
const MAX_PICTURE_PIXELS = 16_777_216;

type PdfJs = typeof import("pdfjs-dist");
type PdfDocument = Awaited<ReturnType<PdfJs["getDocument"]>["promise"]>;

let pdfJsPromise: Promise<PdfJs> | null = null;

/** pdf.js with its worker set, loaded once and only when a PDF is shown. */
function loadPdfJs(): Promise<PdfJs> {
  pdfJsPromise ??= import("pdfjs-dist").then((pdfJs) => {
    pdfJs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    return pdfJs;
  });
  return pdfJsPromise;
}

/** The opened PDFs by source: each is opened once while the UI runs; a failure is not remembered. */
const pdfDocuments = new Map<string, Promise<PdfDocument>>();

function loadPdfDocument(sourceId: string): Promise<PdfDocument> {
  let pdfDocument = pdfDocuments.get(sourceId);
  if (!pdfDocument) {
    pdfDocument = loadPdfJs().then((pdfJs) => pdfJs.getDocument({ url: getMediaUrl(sourceId) }).promise);
    pdfDocument.catch(() => pdfDocuments.delete(sourceId));
    pdfDocuments.set(sourceId, pdfDocument);
  }
  return pdfDocument;
}

/** Draws a PDF page with pdf.js from the source's original: what `PdfPagePainterProvider` holds in the app. */
const paintPdfPageWithPdfJs: PaintPdfPage = async (canvas, pdfPage, widthPx, signal) => {
  const pdfDocument = await loadPdfDocument(pdfPage.sourceId);
  const page = await pdfDocument.getPage(pdfPage.pageIndex + 1);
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
};

/**
 * Replaces how pages of PDFs are drawn for everything below: wrap it around a view that runs without the main process
 * (the state gallery, tests), with a function that paints a stand-in. The app needs no provider.
 */
export const PdfPagePainterProvider = createContext<PaintPdfPage>(paintPdfPageWithPdfJs);

/** The function that draws a page of a PDF source onto a canvas (`PaintPdfPage`). */
export function usePdfPagePainter(): PaintPdfPage {
  return use(PdfPagePainterProvider);
}
