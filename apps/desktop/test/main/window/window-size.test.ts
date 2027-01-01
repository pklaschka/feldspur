/**
 * The smallest size of the window (`apps/desktop/src/main/window/window-size.ts`): 1280 × 720, but never larger than the room
 * the display has.
 */
import { EventEmitter } from "node:events";
import type { BrowserWindow } from "electron";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

const { screen } = await vi.hoisted(async () => {
  const { EventEmitter: Emitter } = await import("node:events");
  const workAreaSize = { width: 1920, height: 1040 };
  return {
    screen: Object.assign(new Emitter(), {
      workAreaSize,
      getPrimaryDisplay: () => ({ workAreaSize: screen.workAreaSize }),
      getDisplayMatching: () => ({ workAreaSize: screen.workAreaSize }),
    }),
  };
});
vi.mock("electron", () => ({ screen }));
const { getStartWindowSizes, keepMinimumSizeWithinDisplay } = await import("../../../src/main/window/window-size.ts");

describe("the smallest window", () => {
  afterEach(() => void screen.removeAllListeners());

  it.each`
    display                       | workAreaWidth | workAreaHeight | width   | height | minWidth | minHeight
    ${"a large display"}          | ${1920}       | ${1040}        | ${1280} | ${800} | ${1280}  | ${720}
    ${"exactly the smallest"}     | ${1280}       | ${720}         | ${1280} | ${720} | ${1280}  | ${720}
    ${"a display with less room"} | ${1152}       | ${648}         | ${1152} | ${648} | ${1152}  | ${648}
  `("on $display is $minWidth × $minHeight", ({ workAreaWidth, workAreaHeight, ...startSizes }) => {
    screen.workAreaSize = { width: workAreaWidth, height: workAreaHeight };
    const { width, height, minWidth, minHeight } = startSizes;
    expect(getStartWindowSizes()).toEqual({ width, height, minWidth, minHeight });
  });

  it("gives way on a smaller display and comes back on a large one", () => {
    const { window, getMinimumSize } = createWindow();
    keepMinimumSizeWithinDisplay(window);
    // When: moved to a small display
    screen.workAreaSize = { width: 1024, height: 700 };
    window.emit("move");
    // Then
    expect(getMinimumSize()).toEqual([1024, 700]);
    // When: that display gets a higher resolution
    screen.workAreaSize = { width: 2560, height: 1400 };
    screen.emit("display-metrics-changed");
    // Then
    expect(getMinimumSize()).toEqual([1280, 720]);
  });

  it("listens to the displays no longer once the window is closed", () => {
    const { window } = createWindow();
    keepMinimumSizeWithinDisplay(window);
    window.emit("closed");
    expect(screen.listenerCount("display-metrics-changed")).toBe(0);
  });
});

/** The part of a window the smallest size needs. */
function createWindow() {
  let minimumSize = [1280, 720];
  const window = Object.assign(new EventEmitter(), {
    isDestroyed: () => false,
    getBounds: () => ({ x: 0, y: 0, width: 1280, height: 800 }),
    getMinimumSize: () => minimumSize,
    setMinimumSize: (width: number, height: number) => void (minimumSize = [width, height]),
  });
  return { window: window as unknown as BrowserWindow, getMinimumSize: () => minimumSize };
}
