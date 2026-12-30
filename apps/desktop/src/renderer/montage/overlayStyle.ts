/**
 * Colors and typeface of the overlays of the montage, read from `styles/tokens.css`: a canvas cannot resolve a CSS
 * variable by itself.
 */

/** Colors and typeface the overlays are drawn with, as text a canvas understands. */
export type OverlayStyle = OverlayColors & { fontFamily: string };

/** The colors of the overlays, each with its token. They are the same in light and dark, as the video is. */
const OVERLAY_COLOR_TOKENS = {
  /**
   * Ground of the bars at the top and bottom and of the labels in the video cells; the video shows through a little.
   */
  barColor: "--montage-overlay-bar-color",
  /** Time, montage ID, names of the files. */
  inkColor: "--montage-overlay-ink-color",
  /** What is less important: session, gap, text of a card. */
  mutedColor: "--montage-overlay-muted-color",
  /** The line above the bar at the bottom. */
  lineColor: "--montage-overlay-line-color",
  /** The name of the episode. */
  episodeColor: "--montage-overlay-episode-color",
  /** The word in front of the running audio sources. */
  audioColor: "--montage-overlay-audio-color",
} as const satisfies Record<string, `--montage-overlay-${string}`>;

type OverlayColors = Record<keyof typeof OVERLAY_COLOR_TOKENS, string>;

/** Reads the overlays' colors and typeface from the page the canvas is drawn in; it must load `styles/tokens.css`. */
export function getOverlayStyle(): OverlayStyle {
  const rootStyle = getComputedStyle(document.documentElement);
  const getToken = (token: string) => rootStyle.getPropertyValue(token).trim();
  const colors = Object.fromEntries(
    Object.entries(OVERLAY_COLOR_TOKENS).map(([colorName, token]) => [colorName, getToken(token)]),
  ) as OverlayColors;
  return { ...colors, fontFamily: getToken("--font-ui") };
}
