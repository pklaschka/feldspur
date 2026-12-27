import type { KeyboardEvent } from "react";
import { hasModifierKey } from "../ui/index.ts";

/** A control that has a use for Space itself: a button is pressed by it, a choice opens, a text field takes it. */
const SPACE_USING_CONTROL_SELECTOR = "button, select, input, textarea";

/**
 * Whether a key pressed in the lightbox of a video is the space bar that starts or stops playing, as outside it. An
 * open dialog holds the commands' keys (`commands/binding.ts`), so the lightbox asks here. A control that
 * uses Space keeps it: the cross closes, “Abspielen” plays, “Ton hören von” opens. No for a key held down, with a modifier, or already dealt with.
 */
export function isPlaybackSpaceKeyDown(event: KeyboardEvent<HTMLElement>): boolean {
  if (event.key !== " " || hasModifierKey(event) || event.repeat || event.defaultPrevented) return false;
  return (event.target as HTMLElement).closest(SPACE_USING_CONTROL_SELECTOR) === null;
}
