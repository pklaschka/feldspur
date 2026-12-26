// @vitest-environment happy-dom
/**
 * The picture of a scan page (`session/scan`): what stands in the place of one that cannot be shown and how it is
 * tried again, and the page shown large as it is turned (`ui/Lightbox`).
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { PDFPagePainterProvider, type PaintPDFPage } from "../src/renderer/platform/index.ts";
import { ScanPagePicture, type ScanPagePictureProps } from "../src/renderer/session/index.ts";
import { Lightbox } from "../src/renderer/ui/index.ts";
import { interact, mount } from "./ui-render.tsx";

const IMAGE_SCAN = { id: "t1", sourceKind: "diary", isPDF: false, fileName: "seite-1.jpg" } as const;
const PDF_SCAN = { id: "t2", sourceKind: "diary", isPDF: true, fileName: "heft.pdf" } as const;

let unmount = () => {};
afterEach(() => unmount());

/** Mounts the picture of a page, PDF pages drawn by `paintPDFPage`. */
async function mountPicture(props: Partial<ScanPagePictureProps>, paintPDFPage: PaintPDFPage = async () => {}) {
  const onFailureChange = vi.fn();
  const createPicture = (more: Partial<ScanPagePictureProps> = {}) => (
    <PDFPagePainterProvider value={paintPDFPage}>
      <ScanPagePicture
        scan={IMAGE_SCAN}
        scanPageIndex={0}
        resolutionWidthPx={100}
        onMeasured={() => {}}
        onFailureChange={onFailureChange}
        {...props}
        {...more}
      />
    </PDFPagePainterProvider>
  );
  const mounted = await mount(createPicture());
  unmount = mounted.unmount;
  await act(async () => {});
  return {
    ...mounted,
    onFailureChange,
    showWith: (more: Partial<ScanPagePictureProps>) => mounted.update(createPicture(more)),
  };
}

describe("a scan page that cannot be shown", () => {
  it("says so in the place of an image, and shows the image again after “Erneut laden”", async () => {
    const { host, onFailureChange } = await mountPicture({});
    await interact(() => void host.querySelector("img")!.dispatchEvent(new Event("error")));
    expect(host.querySelector("img")).toBeNull();
    expect(host.textContent).toContain("seite-1.jpg lässt sich nicht anzeigen.");
    await interact(() => host.querySelector("button")!.click());
    expect(host.querySelector("img")).not.toBeNull();
    expect(onFailureChange.mock.calls).toEqual([[true], [false]]);
  });

  it("draws a PDF page again after “Erneut laden”, and another page by itself", async () => {
    const paintPDFPage = vi.fn<PaintPDFPage>(async () => {}).mockRejectedValueOnce(new Error("broken"));
    const { host, showWith } = await mountPicture({ scan: PDF_SCAN }, paintPDFPage);
    expect(host.textContent).toContain("Diese PDF-Seite lässt sich nicht anzeigen.");
    await showWith({ scanPageIndex: 1 });
    expect(host.querySelector("canvas")).not.toBeNull();
    await showWith({ scanPageIndex: 0 });
    await interact(() => host.querySelector("button")!.click());
    expect(host.querySelector("canvas")).not.toBeNull();
    expect(paintPDFPage).toHaveBeenCalledTimes(3);
  });

  it("says so upright however far the page is turned", async () => {
    const { host } = await mountPicture({ rotationDegrees: 90 });
    await interact(() => void host.querySelector("img")!.dispatchEvent(new Event("error")));
    const failure = host.querySelector("p")!.parentElement!;
    expect(failure.style.getPropertyValue("--upright-rotation-angle")).toBe("-90deg");
  });

  it("offers no button where screen readers do not reach", async () => {
    const { host } = await mountPicture({ offersRetry: false });
    await interact(() => void host.querySelector("img")!.dispatchEvent(new Event("error")));
    expect(host.querySelector("button")).toBeNull();
  });
});

it("names a scan as such, and any other picture by its file", async () => {
  const { host, showWith } = await mountPicture({});
  expect(host.querySelector("img")!.alt).toBe("Scan seite-1.jpg");
  await showWith({ scan: { ...IMAGE_SCAN, sourceKind: "photo", fileName: "aushang.jpg" } });
  expect(host.querySelector("img")!.alt).toBe("aushang.jpg");
});

describe("a picture shown large", () => {
  it.each([
    { rotationDegrees: 0, shownAspectRatio: 0.75 },
    { rotationDegrees: 90, shownAspectRatio: 4 / 3 },
    { rotationDegrees: 180, shownAspectRatio: 0.75 },
  ])("has the room of the page turned by $rotationDegrees degrees", async ({ rotationDegrees, shownAspectRatio }) => {
    HTMLDialogElement.prototype.showModal ??= () => {};
    const canvasRef = (canvas: HTMLCanvasElement | null) => {
      if (canvas) Object.assign(canvas, { width: 600, height: 800 });
    };
    const mounted = await mount(
      <Lightbox open onClose={() => {}} isMagnifiable title="T-01" rotationDegrees={rotationDegrees}>
        <canvas ref={canvasRef} />
      </Lightbox>,
    );
    unmount = mounted.unmount;
    const area = document.querySelector("canvas")!.parentElement!;
    expect(Number(area.style.getPropertyValue("--picture-aspect-ratio"))).toBeCloseTo(shownAspectRatio);
  });
});
