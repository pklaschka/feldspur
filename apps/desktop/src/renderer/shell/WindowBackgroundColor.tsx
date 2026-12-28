/**
 * Keeps the colour of the window behind the page in step with the page's ground. While the window is resized, the
 * system shows that colour where the page has no picture for the new size yet; a light one flashes beside a dark page.
 */
import { useEffect } from "react";
import { useErrorToast } from "../errors/index.ts";
import { usePlatform } from "../platform/index.ts";
import { DARK_SCHEME_QUERY, useIsPictureStageShown } from "../ui/index.ts";

/** The tokens of the two grounds the page can have at its edges. */
const GROUND_COLOR_TOKENS = {
  /** The page itself (`body`). */
  page: "--background",
  /** The stage of a picture or video shown large, which fills the window. */
  pictureStage: "--picture-ground",
} as const satisfies Record<string, `--${string}`>;

/**
 * Tells the main process which colour the window has behind the page: that of the page's ground, or that of the dark
 * stage while a picture or video is shown large, each in the colour scheme of the moment. Sends it when the app
 * starts, when a large view opens or closes, and when the window turns dark or light. Draws nothing. Mount it exactly
 * once at the root.
 */
export function WindowBackgroundColor() {
  const platform = usePlatform();
  // Nobody waits for the call; if it fails, the message says so.
  const showErrorToast = useErrorToast();
  const groundColorToken = useIsPictureStageShown() ? GROUND_COLOR_TOKENS.pictureStage : GROUND_COLOR_TOKENS.page;
  // Syncs the colour of the system's window with the ground the page shows and with the colour scheme.
  useEffect(() => {
    const sendGroundColor = () => {
      const hexColor = readTokenAsHexColor(groundColorToken);
      if (hexColor !== null) platform.setWindowBackgroundColor(hexColor).catch(showErrorToast);
    };
    sendGroundColor();
    const listening = new AbortController();
    matchMedia(DARK_SCHEME_QUERY).addEventListener("change", sendGroundColor, { signal: listening.signal });
    return () => listening.abort();
  }, [platform, groundColorToken, showErrorToast]);
  return null;
}

/**
 * A colour token of the page as the main process takes it. The tokens are written in OKLCH, which the system's window
 * does not understand; painting one pixel with it turns it into the red, green and blue the screen shows.
 *
 * @returns Such as “#27241f”; `null` where the page has no such token or cannot paint (tests without a real page).
 */
function readTokenAsHexColor(colorToken: string): string | null {
  const tokenColor = getComputedStyle(document.documentElement).getPropertyValue(colorToken).trim();
  const renderingContext = document.createElement("canvas").getContext("2d");
  if (tokenColor === "" || !renderingContext) return null;
  renderingContext.fillStyle = tokenColor;
  renderingContext.fillRect(0, 0, 1, 1);
  const [red, green, blue] = renderingContext.getImageData(0, 0, 1, 1).data;
  return `#${[red, green, blue].map((channel) => channel!.toString(16).padStart(2, "0")).join("")}`;
}
