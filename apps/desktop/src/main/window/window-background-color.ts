/**
 * The color of the app's window behind its page. The system shows it where the page has no picture for the window's
 * size yet: before the first one, and at the edge while the window is resized. It should therefore be the color the
 * page has there. The UI says which (`renderer/shell/WindowBackgroundColor.tsx`); until it has, the window takes the
 * page's ground in the system's color scheme.
 */
import { nativeTheme, type BrowserWindow } from "electron";

/**
 * The ground of the page by color scheme, before the UI can say it: the value of `--background` in
 * `renderer/styles/tokens.css` (`test/main/window/window-background-color.test.ts` compares both).
 */
const PAGE_GROUND_HEX_COLORS = { light: "#e8ebe3", dark: "#1a1815" } as const satisfies Record<
  "light" | "dark",
  string
>;

/** A color as the UI sends it: opaque, six hex digits. Anything else sent over IPC is ignored. */
const HEX_COLOR_PATTERN = /^#[0-9a-f]{6}$/;

/**
 * Gives the window the color the page now has at its edges.
 *
 * @param window The app's window; `null` when there is none (any more), then nothing happens.
 * @param hexColor Such as “#27241f”; anything that is no opaque hex color is ignored.
 */
export function setWindowBackgroundColor(window: BrowserWindow | null, hexColor: string): void {
  if (!window || window.isDestroyed() || !HEX_COLOR_PATTERN.test(hexColor)) return;
  window.setBackgroundColor(hexColor);
}

/** The color a new window starts with, as `BrowserWindow` takes it. */
export function getStartWindowBackgroundColor(): string {
  return PAGE_GROUND_HEX_COLORS[nativeTheme.shouldUseDarkColors ? "dark" : "light"];
}
