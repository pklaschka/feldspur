// @vitest-environment happy-dom
/**
 * The pictures of the session transcript as JPEG (`apps/desktop/src/renderer/platform/images/imageRefJPEG.ts`): which part
 * of the original is copied, how large the picture gets, and how a page of a PDF is asked for. happy-dom draws nothing,
 * so the canvas is a stand-in that notes what it was asked to draw.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { renderImageRefJPEG, type PaintPDFPage } from "../../../src/renderer/platform/index.ts";

const context2D = { fillStyle: "", fillRect: vi.fn(), drawImage: vi.fn() };
const createdCanvases: { width: number; height: number }[] = [];

const closeBitmap = vi.fn();

const paintPDFPage = vi.fn<PaintPDFPage>(async (canvas, _pdfPage, widthPx) => {
  Object.assign(canvas, { width: widthPx, height: widthPx * 1.5 });
});

const PHOTO_OPTIONS = { isPDF: false, mediaAddress: "blob:photo", paintPDFPage, maxWidthPx: 1000 };
const PDF_OPTIONS = { ...PHOTO_OPTIONS, isPDF: true };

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
    loadImagesWithSize(1, 1);
    vi.stubGlobal("createImageBitmap", async () => Promise.reject(new DOMException("no image", "EncodingError")));
    await expect(renderImageRefJPEG({ sourceId: "photo" }, PHOTO_OPTIONS)).rejects.toThrow("no image");
    vi.stubGlobal("fetch", async () => new Response(null, { status: 404 }));
    await expect(renderImageRefJPEG({ sourceId: "photo" }, PHOTO_OPTIONS)).rejects.toThrow("404");
  });

  it("holds at most two originals at once and lets each go as soon as it is copied", async () => {
    loadImagesWithSize(4000, 3000);
    let openCount = 0;
    let mostOpenCount = 0;
    vi.stubGlobal("createImageBitmap", async () => {
      mostOpenCount = Math.max(mostOpenCount, ++openCount);
      return { width: 4000, height: 3000, close: () => openCount-- };
    });
    const pictures = Array.from({ length: 7 }, () => renderImageRefJPEG({ sourceId: "photo" }, PHOTO_OPTIONS));
    expect(await Promise.all(pictures)).toHaveLength(7);
    expect(mostOpenCount).toBe(2);
    expect(openCount).toBe(0);
  });
});

describe("a picture that never gets done", () => {
  it("is given up when its time has run out, and the next one gets its turn", async () => {
    loadImagesWithSize(400, 300);
    // Given: two pictures whose decoding never ends take both turns
    vi.stubGlobal("createImageBitmap", () => new Promise(() => {}));
    const stuckPictures = [1, 2].map(() =>
      renderImageRefJPEG({ sourceId: "stuck" }, { ...PHOTO_OPTIONS, timeLimitDurationMs: 50 }),
    );
    const failures = Promise.allSettled(stuckPictures);
    const nextPicture = renderImageRefJPEG({ sourceId: "photo" }, PHOTO_OPTIONS);
    await new Promise((resolve) => setTimeout(resolve, 10));
    loadImagesWithSize(400, 300);
    // Then
    expect(await failures).toMatchObject([{ reason: { name: "TimeoutError" } }, { reason: { name: "TimeoutError" } }]);
    expect(await nextPicture).toBeInstanceOf(Uint8Array);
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
      renderImageRefJPEG({ sourceId: "scan" }, { ...PDF_OPTIONS, abortSignal: abortController.signal }),
    ).rejects.toThrow("aborted");
    expect(createdCanvases).toEqual([]);
  });
});

/** Lets every original load as a picture of this size. */
function loadImagesWithSize(width: number, height: number) {
  vi.stubGlobal("fetch", async () => new Response("photo"));
  vi.stubGlobal("createImageBitmap", async () => ({ width, height, close: closeBitmap }));
}

/** The rectangle of the original that was copied: x, y, width, height in pixels. */
function getCopiedPart() {
  return context2D.drawImage.mock.lastCall!.slice(1, 5);
}
