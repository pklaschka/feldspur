// @vitest-environment happy-dom
/**
 * The pictures of the session transcript as JPEG (`apps/desktop/src/renderer/platform/imageRefPicture.ts`): which part
 * of the original is copied, how large the picture gets, and how a page of a PDF is asked for. happy-dom draws nothing,
 * so the canvas is a stand-in that notes what it was asked to draw.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { renderImageRefJPEG, type PaintPDFPage } from "../src/renderer/platform/index.ts";

const context2D = { fillStyle: "", fillRect: vi.fn(), drawImage: vi.fn() };
const createdCanvases: { width: number; height: number }[] = [];

class StandInOffscreenCanvas {
  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    createdCanvases.push({ width, height });
  }
  getContext = () => context2D;
  convertToBlob = async (options: { type: string }) => new Blob(["jpeg"], { type: options.type });
}

/** Lets every `<img>` load as a picture of this size. */
function loadImagesWithSize(naturalWidth: number, naturalHeight: number) {
  vi.spyOn(HTMLImageElement.prototype, "decode").mockResolvedValue();
  vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(naturalWidth);
  vi.spyOn(HTMLImageElement.prototype, "naturalHeight", "get").mockReturnValue(naturalHeight);
}

const paintPDFPage = vi.fn<PaintPDFPage>(async (canvas, _pdfPage, widthPx) => {
  Object.assign(canvas, { width: widthPx, height: widthPx * 1.5 });
});

const PHOTO_OPTIONS = { isPDF: false, mediaAddress: "blob:photo", paintPDFPage, maxWidthPx: 1000 };
const PDF_OPTIONS = { ...PHOTO_OPTIONS, isPDF: true };

/** The rectangle of the original that was copied: x, y, width, height in pixels. */
const getCopiedPart = () => context2D.drawImage.mock.lastCall!.slice(1, 5);

beforeEach(() => {
  vi.stubGlobal("OffscreenCanvas", StandInOffscreenCanvas);
  createdCanvases.length = 0;
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("a picture of the session transcript", () => {
  it("shows the whole photo, scaled down to the width asked for", async () => {
    loadImagesWithSize(4000, 3000);
    const jpegBytes = await renderImageRefJPEG({ sourceId: "photo" }, PHOTO_OPTIONS);
    expect(getCopiedPart()).toEqual([0, 0, 4000, 3000]);
    expect(createdCanvases).toEqual([{ width: 1000, height: 750 }]);
    expect(new TextDecoder().decode(jpegBytes)).toBe("jpeg");
  });

  it("is never larger than the original, and its sides are even", async () => {
    loadImagesWithSize(301, 199);
    await renderImageRefJPEG({ sourceId: "photo" }, PHOTO_OPTIONS);
    expect(createdCanvases).toEqual([{ width: 302, height: 200 }]);
  });

  it("shows of a scan only what the frame of the diary entry encloses", async () => {
    loadImagesWithSize(2000, 3000);
    const diaryEntryFrame = { scanPageIndex: 0, x: 0.1, y: 0.5, width: 0.25, height: 0.2 };
    await renderImageRefJPEG({ sourceId: "scan", diaryEntryFrame }, PHOTO_OPTIONS);
    expect(getCopiedPart()).toEqual([200, 1500, 500, 600]);
    expect(createdCanvases).toEqual([{ width: 500, height: 600 }]);
  });

  it("fails when the original cannot be read, so the caller can show the placeholder", async () => {
    vi.spyOn(HTMLImageElement.prototype, "decode").mockRejectedValue(new DOMException("no image", "EncodingError"));
    await expect(renderImageRefJPEG({ sourceId: "photo" }, PHOTO_OPTIONS)).rejects.toThrow("no image");
  });
});

describe("a picture from a page of a PDF", () => {
  it.each`
    frameWidth | pageWidthPx | reason
    ${1}       | ${1000}     | ${"the whole page as wide as the picture"}
    ${0.5}     | ${2000}     | ${"half of it from a page twice as wide"}
    ${0.1}     | ${2400}     | ${"a small frame from the widest page that is drawn"}
  `("draws $reason", async ({ frameWidth, pageWidthPx }) => {
    const diaryEntryFrame = { scanPageIndex: 2, x: 0, y: 0, width: frameWidth, height: 0.5 };
    await renderImageRefJPEG({ sourceId: "scan", diaryEntryFrame }, PDF_OPTIONS);
    expect(paintPDFPage).toHaveBeenCalledWith(
      expect.any(HTMLCanvasElement),
      { sourceId: "scan", scanPageIndex: 2 },
      pageWidthPx,
      expect.any(AbortSignal),
    );
    expect(getCopiedPart()).toEqual([0, 0, pageWidthPx * frameWidth, pageWidthPx * 0.75]);
  });

  it("takes the first page without a frame", async () => {
    await renderImageRefJPEG({ sourceId: "scan" }, PDF_OPTIONS);
    expect(paintPDFPage.mock.lastCall![1]).toEqual({ sourceId: "scan", scanPageIndex: 0 });
  });

  it("stops when the picture is no longer needed", async () => {
    const abortController = new AbortController();
    paintPDFPage.mockImplementationOnce(async () => abortController.abort());
    await expect(
      renderImageRefJPEG({ sourceId: "scan" }, { ...PDF_OPTIONS, signal: abortController.signal }),
    ).rejects.toThrow("aborted");
    expect(createdCanvases).toEqual([]);
  });
});
