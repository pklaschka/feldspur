/**
 * The color of the window behind the page in the main process (`apps/desktop/src/main/window/window-background-color.ts`):
 * what a new window starts with, and which colors from the UI it takes.
 */
import { readFileSync } from "node:fs";
import type { BrowserWindow } from "electron";
import { describe, expect, it, vi } from "vite-plus/test";

const { nativeTheme } = vi.hoisted(() => ({ nativeTheme: { shouldUseDarkColors: false } }));
/** `--background` is declared twice in this form: for the light scheme first, then for the dark one. */
const PAGE_GROUND_PATTERN = /--background: oklch\(([\d.]+)% ([\d.]+) var\((--hue-\w+)\)\)/g;
vi.mock("electron", () => ({ nativeTheme }));
const { getStartWindowBackgroundColor, setWindowBackgroundColor } =
  await import("../../../src/main/window/window-background-color.ts");

const TOKENS_CSS = readFileSync(new URL("../../../src/renderer/styles/tokens.css", import.meta.url), "utf8");

describe("the color a new window starts with", () => {
  it.each`
    colorScheme | shouldUseDarkColors | declarationIndex
    ${"light"}  | ${false}            | ${0}
    ${"dark"}   | ${true}             | ${1}
  `(
    "is the page's ground from the tokens in the $colorScheme scheme",
    ({ shouldUseDarkColors, declarationIndex }: { shouldUseDarkColors: boolean; declarationIndex: number }) => {
      nativeTheme.shouldUseDarkColors = shouldUseDarkColors;
      const [, lightnessPercent, chroma, hueToken] = [...TOKENS_CSS.matchAll(PAGE_GROUND_PATTERN)][declarationIndex]!;
      const hueDegrees = new RegExp(`${hueToken}: (\\d+);`).exec(TOKENS_CSS)![1];
      expect(getStartWindowBackgroundColor()).toBe(
        toHexColor(Number(lightnessPercent) / 100, Number(chroma), Number(hueDegrees)),
      );
    },
  );
});

describe("the color the UI sends", () => {
  it("becomes the window's", () => {
    const { window, setBackgroundColor } = createWindow();
    setWindowBackgroundColor(window, "#27241f");
    expect(setBackgroundColor).toHaveBeenCalledExactlyOnceWith("#27241f");
  });

  it.each(["", "red", "#fff", "#27241f80", "27241f", "#27241f;", "rgb(0 0 0)", "#27241g", "#27241f\n"])(
    "is ignored when it is no opaque hex color: %j",
    (sentText) => {
      const { window, setBackgroundColor } = createWindow();
      setWindowBackgroundColor(window, sentText);
      expect(setBackgroundColor).not.toHaveBeenCalled();
    },
  );

  it("goes nowhere when the window is closed or there is none", () => {
    const { window, setBackgroundColor } = createWindow({ isDestroyed: true });
    setWindowBackgroundColor(window, "#27241f");
    setWindowBackgroundColor(null, "#27241f");
    expect(setBackgroundColor).not.toHaveBeenCalled();
  });
});

/** The part of a window its color needs. */
function createWindow({ isDestroyed = false } = {}) {
  const setBackgroundColor = vi.fn();
  const window = { isDestroyed: () => isDestroyed, setBackgroundColor } as unknown as BrowserWindow;
  return { window, setBackgroundColor };
}

/** An OKLCH color in the red, green and blue of the screen (matrices of CSS Color 4). `lightness` runs from 0 to 1. */
function toHexColor(lightness: number, chroma: number, hueDegrees: number): string {
  const hueRadians = (hueDegrees * Math.PI) / 180;
  const [greenRed, blueYellow] = [chroma * Math.cos(hueRadians), chroma * Math.sin(hueRadians)];
  const long = (lightness + 0.3963377774 * greenRed + 0.2158037573 * blueYellow) ** 3;
  const medium = (lightness - 0.1055613458 * greenRed - 0.0638541728 * blueYellow) ** 3;
  const short = (lightness - 0.0894841775 * greenRed - 1.291485548 * blueYellow) ** 3;
  const linearChannels = [
    4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short,
    -1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short,
    -0.0041960863 * long - 0.7034186147 * medium + 1.707614701 * short,
  ];
  const toHexPair = (linearChannel: number) =>
    Math.round(255 * (1.055 * linearChannel ** (1 / 2.4) - 0.055))
      .toString(16)
      .padStart(2, "0");
  return `#${linearChannels.map(toHexPair).join("")}`;
}
