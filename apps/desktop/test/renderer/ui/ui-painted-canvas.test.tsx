// @vitest-environment happy-dom
/**
 * `usePaintedCanvas` (`apps/desktop/src/renderer/ui/lightbox/paintedCanvas.ts`): a canvas is painted when it appears and again
 * when the window turns dark or light, and no longer once it is gone.
 */
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { usePaintedCanvas } from "../../../src/renderer/ui/index.ts";
import { mount } from "./ui-render.tsx";

afterEach(() => vi.restoreAllMocks());

describe("usePaintedCanvas", () => {
  it("paints at once, again with every change of the color scheme, and not after the canvas is gone", async () => {
    // Given: a canvas that can be painted on, and a color scheme the test can switch
    const renderingContext = {} as CanvasRenderingContext2D;
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(renderingContext as never);
    const darkScheme = new EventTarget();
    vi.spyOn(window, "matchMedia").mockReturnValue(darkScheme as MediaQueryList);
    const paint = vi.fn();
    function PaintedCanvas() {
      return <canvas ref={usePaintedCanvas(paint)} />;
    }

    // When: it appears
    const mounted = await mount(<PaintedCanvas />);
    // Then: it is painted
    expect(paint).toHaveBeenCalledWith(mounted.host.querySelector("canvas"), renderingContext);
    paint.mockClear();

    // When: the window turns dark
    darkScheme.dispatchEvent(new Event("change"));
    // Then: it is painted in the new color
    expect(paint).toHaveBeenCalledOnce();

    // When: the canvas is gone and the window turns light again
    mounted.unmount();
    darkScheme.dispatchEvent(new Event("change"));
    // Then: nothing is painted any more
    expect(paint).toHaveBeenCalledOnce();
  });
});
