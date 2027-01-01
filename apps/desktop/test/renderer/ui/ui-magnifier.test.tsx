// @vitest-environment happy-dom
/**
 * The lens over a picture (`ui/lightbox/Magnifier.tsx`): where it appears as the magnifier is switched on, and where it is once
 * the pointer has left the picture (findings 5 and 7 of the third test round on 27.12.2026).
 */
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { Magnifier } from "../../../src/renderer/ui/index.ts";
import { interact, mount } from "./ui-render.tsx";

interface MagnifierOptions {
  keyboardPoint?: { x: number; y: number } | null;
  rotationDegrees?: number;
}

/** The picture in the window: 400 × 200 px, its top left corner at 100, 50. */
const PICTURE_BOUNDS = { left: 100, top: 50, width: 400, height: 200 };
/** A spot of the window beside the picture, on the page around it. */
const BESIDE_PICTURE = { clientX: 20, clientY: 20 };
const FRAME_MIDDLE = { x: 0.5, y: 0.5 };

let unmountMagnifier: (() => void) | undefined;
let mountedPicture: Awaited<ReturnType<typeof mount>> | undefined;

afterEach(async () => {
  unmountMagnifier?.();
  unmountMagnifier = undefined;
  // The pointer leaves the window, so the next test starts without one.
  await interact(() => document.body.dispatchEvent(new MouseEvent("pointerout", { bubbles: true })));
  vi.restoreAllMocks();
});

describe("the lens as the magnifier is switched on", () => {
  it("is under the pointer at once where the pointer already stands over the picture", async () => {
    // Given: the pointer came to rest over the picture before the magnifier was on
    const picture = await addPicture();
    await movePointer(picture, "pointermove", { clientX: 400, clientY: 100 });

    // When: switched on, without a further move
    const { lens } = await mountMagnifier();

    // Then
    expect(lens.hidden).toBe(false);
    expect(getLensPoint(lens)).toEqual({ x: "75%", y: "25%" });
  });

  it("is not shown while the pointer stands beside the picture, and comes as the pointer moves over it", async () => {
    // Given
    const picture = await addPicture();
    await movePointer(document.body, "pointermove", BESIDE_PICTURE);

    // When, Then
    const { lens } = await mountMagnifier();
    expect(lens.hidden).toBe(true);

    // When, Then
    await movePointer(picture, "pointermove", { clientX: 300, clientY: 150 });
    expect(lens.hidden).toBe(false);
    expect(getLensPoint(lens)).toEqual({ x: "50%", y: "50%" });
  });

  it("is not shown where the pointer has not been in the window at all (switched on by the keyboard)", async () => {
    await addPicture();
    const { lens } = await mountMagnifier();
    expect(lens.hidden).toBe(true);
  });

  it("is not shown where something else lies over the picture under the pointer", async () => {
    // Given: the pointer within the picture's bounds, but on a sheet above it
    const picture = await addPicture();
    await movePointer(picture, "pointermove", { clientX: 400, clientY: 100 });
    const sheet = document.body.appendChild(document.createElement("aside"));
    vi.spyOn(document, "elementFromPoint").mockReturnValue(sheet);

    // When, Then
    const { lens } = await mountMagnifier();
    expect(lens.hidden).toBe(true);
  });
});

describe("the lens once the pointer has left the picture", () => {
  it("goes, and comes back where the pointer enters the picture again", async () => {
    // Given
    const picture = await addPicture();
    const { lens, shownArea } = await mountMagnifier();
    await movePointer(picture, "pointermove", { clientX: 400, clientY: 100 });
    expect(lens.hidden).toBe(false);

    // When: the pointer leaves the picture to the right
    await movePointer(shownArea, "pointerleave", { clientX: 520, clientY: 60 });

    // Then: neither at the edge nor in the middle
    expect(lens.hidden).toBe(true);

    // When: it enters again at another spot
    await movePointer(picture, "pointermove", { clientX: 200, clientY: 200 });

    // Then
    expect(lens.hidden).toBe(false);
    expect(getLensPoint(lens)).toEqual({ x: "25%", y: "75%" });
  });

  it("stays under the standing pointer when the picture is turned meanwhile", async () => {
    // Given
    const picture = await addPicture();
    const { lens, update } = await mountMagnifier();
    await movePointer(picture, "pointermove", { clientX: 200, clientY: 200 });

    // When
    await update({ rotationDegrees: 90 });

    // Then
    expect(lens.hidden).toBe(false);
    expect(getLensPoint(lens)).toEqual({ x: "25%", y: "75%" });
  });

  it("goes when the page scrolls the picture away from under the standing pointer", async () => {
    // Given
    const picture = await addPicture();
    const { lens } = await mountMagnifier();
    await movePointer(picture, "pointermove", { clientX: 200, clientY: 200 });

    // When: after the scroll, the page around the picture is under the pointer
    vi.spyOn(document, "elementFromPoint").mockReturnValue(document.body);
    await interact(() => document.dispatchEvent(new Event("scroll")));

    // Then
    expect(lens.hidden).toBe(true);
  });
});

describe("the lens at the spot the keyboard is at", () => {
  it("stands there while the pointer is not over the picture, also right after it was switched on", async () => {
    await addPicture();
    const { lens } = await mountMagnifier({ keyboardPoint: FRAME_MIDDLE });
    expect(lens.hidden).toBe(false);
    expect(getLensPoint(lens)).toEqual({ x: "50%", y: "50%" });
  });

  it("follows whichever moved last: the pointer over the picture, then the keyboard on to another spot", async () => {
    // Given: the keyboard at a frame
    const picture = await addPicture();
    const { lens, update } = await mountMagnifier({ keyboardPoint: FRAME_MIDDLE });

    // When, Then: the pointer moves over the picture and takes the lens
    await movePointer(picture, "pointermove", { clientX: 400, clientY: 100 });
    expect(getLensPoint(lens)).toEqual({ x: "75%", y: "25%" });

    // When, Then: the keyboard goes on to the next frame and takes it back, the pointer still over the picture
    await update({ keyboardPoint: { x: 0.25, y: 0.5 } });
    expect(getLensPoint(lens)).toEqual({ x: "25%", y: "50%" });

    // When, Then: the keyboard leaves the picture, and the pointer is still over it
    await update({ keyboardPoint: null });
    expect(lens.hidden).toBe(false);
    expect(getLensPoint(lens)).toEqual({ x: "75%", y: "25%" });
  });

  it("is where the lens goes back to when the pointer leaves the picture", async () => {
    // Given
    const picture = await addPicture();
    const { lens, shownArea } = await mountMagnifier({ keyboardPoint: FRAME_MIDDLE });
    await movePointer(picture, "pointermove", { clientX: 400, clientY: 100 });

    // When
    await movePointer(shownArea, "pointerleave", { clientX: 520, clientY: 60 });

    // Then
    expect(lens.hidden).toBe(false);
    expect(getLensPoint(lens)).toEqual({ x: "50%", y: "50%" });
  });
});

/**
 * Puts the picture's place with the picture on the page, the magnifier still off. What is at a spot of the window
 * depends on where the pointer was last moved (happy-dom knows no layout).
 */
async function addPicture(): Promise<HTMLImageElement> {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(PICTURE_BOUNDS as DOMRect);
  let elementUnderPointer: Element | null = null;
  const keepElementUnderPointer = (event: Event) => (elementUnderPointer = event.target as Element);
  document.addEventListener("pointermove", keepElementUnderPointer, true);
  vi.spyOn(document, "elementFromPoint").mockImplementation(() => elementUnderPointer);
  const mounted = await mount(getMagnifiedPicture(null));
  mountedPicture = mounted;
  unmountMagnifier = () => {
    document.removeEventListener("pointermove", keepElementUnderPointer, true);
    mounted.unmount();
  };
  return mounted.host.querySelector("img")!;
}

/** Switches the magnifier on: the lens comes into the picture's place. */
async function mountMagnifier(options: MagnifierOptions = {}) {
  await mountedPicture!.update(getMagnifiedPicture(options));
  const shownArea = mountedPicture!.host.querySelector<HTMLElement>("#shown-area")!;
  return {
    shownArea,
    lens: shownArea.querySelector<HTMLCanvasElement>("canvas")!,
    update: (changedOptions: MagnifierOptions) =>
      mountedPicture!.update(getMagnifiedPicture({ ...options, ...changedOptions })),
  };
}

/** The picture in its place, under the magnifier unless `magnifierOptions` is `null`. */
function getMagnifiedPicture(magnifierOptions: MagnifierOptions | null) {
  return (
    <div id="shown-area">
      <img id="magnified" alt="" />
      {magnifierOptions && (
        <Magnifier
          getMagnifiedElement={findMagnifiedPicture}
          keyboardPoint={magnifierOptions.keyboardPoint}
          rotationDegrees={magnifierOptions.rotationDegrees}
        />
      )}
    </div>
  );
}

function findMagnifiedPicture() {
  return document.querySelector<HTMLImageElement>("img#magnified");
}

function movePointer(target: HTMLElement, eventType: string, pointer: { clientX: number; clientY: number }) {
  return interact(() => target.dispatchEvent(new MouseEvent(eventType, { ...pointer, bubbles: true })));
}

function getLensPoint(lens: HTMLCanvasElement) {
  return { x: lens.style.getPropertyValue("--lens-x"), y: lens.style.getPropertyValue("--lens-y") };
}
