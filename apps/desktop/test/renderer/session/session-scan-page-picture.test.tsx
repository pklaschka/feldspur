// @vitest-environment happy-dom
/**
 * The picture of a scan page (`session/scan`): what stands in the place of one that cannot be shown and how it is
 * tried again, and the page in the lightbox as it is turned (`ui/Lightbox`).
 */
import { getKeyboardLayoutStore } from "@tanstack/hotkeys";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { PDFPagePainterProvider, type PaintPDFPage } from "../../../src/renderer/platform/index.ts";
import { ScanPagePicture, type ScanPagePictureProps } from "../../../src/renderer/session/index.ts";
import { Lightbox } from "../../../src/renderer/ui/index.ts";
import { interact, mount } from "../ui/ui-render.tsx";

const IMAGE_SCAN = { id: "t1", sourceKind: "diary", isPDF: false, fileName: "seite-1.jpg" } as const;
const PDF_SCAN = { id: "t2", sourceKind: "diary", isPDF: true, fileName: "heft.pdf" } as const;

/** The picture's place in the window, for the magnifier: happy-dom knows no layout. */
const PICTURE_BOUNDS = { left: 100, top: 50, width: 400, height: 200 };

let unmount = () => {};
afterEach(() => {
  unmount();
  vi.restoreAllMocks();
});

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
    const { host } = await mountPicture({ onFailureShow: "message" });
    await interact(() => void host.querySelector("img")!.dispatchEvent(new Event("error")));
    expect(host.textContent).toContain("seite-1.jpg lässt sich nicht anzeigen.");
    expect(host.querySelector("button")).toBeNull();
  });

  it("leaves its place empty where the caller says it, and still reports the failure", async () => {
    const { host, onFailureChange } = await mountPicture({ onFailureShow: "nothing" });
    await interact(() => void host.querySelector("img")!.dispatchEvent(new Event("error")));
    expect(host.querySelector("img")).toBeNull();
    expect(host.textContent).toBe("");
    expect(onFailureChange.mock.calls).toEqual([[true]]);
  });
});

it("names a scan as such, and any other picture by its file", async () => {
  const { host, showWith } = await mountPicture({});
  expect(host.querySelector("img")!.alt).toBe("Scan seite-1.jpg");
  await showWith({ scan: { ...IMAGE_SCAN, sourceKind: "photo", fileName: "aushang.jpg" } });
  expect(host.querySelector("img")!.alt).toBe("aushang.jpg");
});

it("reports its proportions to a caller that asks for them, and loads as well for one that does not", async () => {
  // Given: an image of 400 × 300, and a caller that wants its proportions
  const onMeasured = vi.fn();
  const { host, showWith } = await mountPicture({ onMeasured });
  const loadImage = () =>
    interact(() => {
      const image = host.querySelector("img")!;
      Object.defineProperties(image, { naturalWidth: { value: 400 }, naturalHeight: { value: 300 } });
      image.dispatchEvent(new Event("load"));
    });
  await loadImage();
  expect(onMeasured).toHaveBeenCalledExactlyOnceWith(4 / 3);

  // When: the caller asks for nothing, as the small pictures of the thumbnail pager do, then it loads all the same
  await showWith({ onMeasured: undefined });
  await loadImage();
  expect(host.querySelector("img")).not.toBeNull();
  expect(onMeasured).toHaveBeenCalledOnce();
});

describe("a picture in the lightbox", () => {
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
        <canvas ref={canvasRef} role="img" aria-label="Scan heft.pdf" />
      </Lightbox>,
    );
    unmount = mounted.unmount;
    const area = document.querySelector("canvas")!.parentElement!;
    expect(Number(area.style.getPropertyValue("--picture-aspect-ratio"))).toBeCloseTo(shownAspectRatio);
  });

  it("takes the magnifier away while the picture cannot be shown, and lays it over the picture again", async () => {
    // Given: a picture under the magnifier, the pointer standing over it
    const { lightbox } = await mountLightboxPicture();
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(PICTURE_BOUNDS as DOMRect);
    vi.spyOn(document, "elementFromPoint").mockImplementation(() => lightbox.querySelector("img"));
    await interact(() => pressMagnifierKey(lightbox));
    await interact(() => movePointerOverPicture(lightbox));
    expect(getLens().hidden).toBe(false);

    // When: it cannot be loaded
    await interact(() => void lightbox.querySelector("img")!.dispatchEvent(new Event("error")));

    // Then
    expect(getLens().hidden).toBe(true);

    // When: it is loaded once more
    await interact(() => getRetryButton(lightbox).click());

    // Then: under the pointer again, which has not moved
    expect(getLens().hidden).toBe(false);
  });

  it("prints the key of the magnifier as the person's keyboard has it at that place", async () => {
    // Given: a keyboard that prints “N” where the US layout has its L
    const keyboardLayoutStore = getKeyboardLayoutStore();
    const layoutBefore = keyboardLayoutStore.state;
    keyboardLayoutStore.setState(() => new Map([["KeyL", "n"]]));
    try {
      // When
      const { lightbox } = await mountLightboxPicture();

      // Then: the button names that key, on itself and for screen readers
      const magnifierButton = [...lightbox.querySelectorAll("button")].find((button) =>
        button.textContent.includes("Lupe"),
      )!;
      expect(magnifierButton.querySelector("kbd")!.textContent).toBe("N");
      expect(magnifierButton.getAttribute("aria-keyshortcuts")).toBe("N");
    } finally {
      // After the lightbox has gone, so the layout does not change under a mounted component.
      unmount();
      unmount = () => {};
      keyboardLayoutStore.setState(() => layoutBefore);
    }
  });

  it("moves the focus to the heading when the control with the focus goes, so its keys go on working", async () => {
    // Given: the focus on “Erneut laden”
    const { lightbox } = await mountLightboxPicture();
    await interact(() => void lightbox.querySelector("img")!.dispatchEvent(new Event("error")));
    getRetryButton(lightbox).focus();

    // When: pressed, it makes way for the picture
    await interact(() => getRetryButton(lightbox).click());

    // Then
    expect(lightbox.querySelector("button")?.textContent).not.toBe("Erneut laden");
    expect(document.activeElement).toBe(lightbox.querySelector("h1"));
  });
});

/** Mounts an image scan in the lightbox. */
async function mountLightboxPicture() {
  const mounted = await mount(
    <Lightbox open onClose={() => {}} isMagnifiable title="T-01">
      <ScanPagePicture scan={IMAGE_SCAN} scanPageIndex={0} resolutionWidthPx={100} />
    </Lightbox>,
  );
  unmount = mounted.unmount;
  return { lightbox: mounted.host.querySelector("dialog")! };
}

function pressMagnifierKey(lightbox: HTMLDialogElement): void {
  lightbox.querySelector("h1")!.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyL", key: "l", bubbles: true }));
}

function movePointerOverPicture(lightbox: HTMLDialogElement): void {
  const pointerMove = new MouseEvent("pointermove", { clientX: 300, clientY: 150, bubbles: true });
  lightbox.querySelector("img")!.dispatchEvent(pointerMove);
}

/** The lens of the magnifier: the canvas without a name. */
function getLens(): HTMLCanvasElement {
  return document.querySelector<HTMLCanvasElement>("canvas:not([role])")!;
}

function getRetryButton(lightbox: HTMLDialogElement): HTMLButtonElement {
  return [...lightbox.querySelectorAll("button")].find((button) => button.textContent === "Erneut laden")!;
}

/** Mounts the picture of a page, PDF pages drawn by `paintPDFPage`. */
async function mountPicture(props: Partial<ScanPagePictureProps>, paintPDFPage: PaintPDFPage = async () => {}) {
  const onFailureChange = vi.fn();
  const createPicture = (more: Partial<ScanPagePictureProps> = {}) => (
    <PDFPagePainterProvider value={paintPDFPage}>
      <ScanPagePicture
        scan={IMAGE_SCAN}
        scanPageIndex={0}
        resolutionWidthPx={100}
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
