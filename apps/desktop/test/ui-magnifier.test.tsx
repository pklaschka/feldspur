// @vitest-environment happy-dom
/**
 * The lens over a picture (`ui/Magnifier.tsx`): where it stands once the pointer has left the picture (finding 8 of the
 * second test round on 27.12.2026).
 */
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { Magnifier } from "../src/renderer/ui/index.ts";
import { interact, mount } from "./ui-render.tsx";

const PICTURE_BOUNDS = { left: 100, top: 50, width: 400, height: 200 };
const PICTURE_MIDDLE = { x: 0.5, y: 0.5 };

let unmountMagnifier: (() => void) | undefined;

describe("the lens once the pointer has left the picture", () => {
  afterEach(() => {
    unmountMagnifier?.();
    unmountMagnifier = undefined;
    vi.restoreAllMocks();
  });

  it("stands in the middle of the picture until the pointer comes", async () => {
    const { lens } = await mountMagnifiedPicture({ staysWherePointerLeft: true });
    expect(getLensPoint(lens)).toEqual({ x: "50%", y: "50%" });
  });

  it("stays at the edge where the pointer left the picture, where the picture is looked at as a whole", async () => {
    // Given
    const { lens, shownArea } = await mountMagnifiedPicture({ staysWherePointerLeft: true });
    await movePointer(shownArea, "pointermove", { clientX: 400, clientY: 100 });
    expect(getLensPoint(lens)).toEqual({ x: "75%", y: "25%" });

    // When: the pointer leaves the picture to the right, a little below its upper edge
    await movePointer(shownArea, "pointerleave", { clientX: 520, clientY: 60 });

    // Then: no jump back to the middle
    expect(getLensPoint(lens)).toEqual({ x: "100%", y: "5%" });
    expect(lens.hidden).toBe(false);
  });

  it("goes back to the spot worked on, where the caller names one", async () => {
    // Given
    const { lens, shownArea } = await mountMagnifiedPicture({ staysWherePointerLeft: false });
    await movePointer(shownArea, "pointermove", { clientX: 400, clientY: 100 });

    // When
    await movePointer(shownArea, "pointerleave", { clientX: 520, clientY: 60 });

    // Then
    expect(getLensPoint(lens)).toEqual({ x: "50%", y: "50%" });
  });

  it("stays where the pointer left when the picture is turned meanwhile", async () => {
    // Given
    const { lens, shownArea, update } = await mountMagnifiedPicture({ staysWherePointerLeft: true });
    await movePointer(shownArea, "pointermove", { clientX: 200, clientY: 200 });
    await movePointer(shownArea, "pointerleave", { clientX: 200, clientY: 260 });

    // When
    await update(90);

    // Then
    expect(getLensPoint(lens)).toEqual({ x: "25%", y: "100%" });
  });
});

async function mountMagnifiedPicture(options: { staysWherePointerLeft: boolean }) {
  const getMagnifiedElement = () => document.querySelector<HTMLImageElement>("img#magnified");
  const getElement = (rotationDegrees: number) => (
    <div id="shown-area">
      <img id="magnified" alt="" />
      <Magnifier
        getMagnifiedElement={getMagnifiedElement}
        restingPoint={PICTURE_MIDDLE}
        staysWherePointerLeft={options.staysWherePointerLeft}
        rotationDegrees={rotationDegrees}
      />
    </div>
  );
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(PICTURE_BOUNDS as DOMRect);
  const mounted = await mount(getElement(0));
  unmountMagnifier = mounted.unmount;
  const shownArea = mounted.host.querySelector<HTMLElement>("#shown-area")!;
  return {
    shownArea,
    lens: shownArea.querySelector<HTMLCanvasElement>("canvas")!,
    update: (rotationDegrees: number) => mounted.update(getElement(rotationDegrees)),
  };
}

function movePointer(shownArea: HTMLElement, eventType: string, pointer: { clientX: number; clientY: number }) {
  return interact(() => shownArea.dispatchEvent(new MouseEvent(eventType, pointer)));
}

function getLensPoint(lens: HTMLCanvasElement) {
  return { x: lens.style.getPropertyValue("--lens-x"), y: lens.style.getPropertyValue("--lens-y") };
}
