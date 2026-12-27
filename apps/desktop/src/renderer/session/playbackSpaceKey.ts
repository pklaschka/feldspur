import type { KeyboardEvent } from "react";
import { hasModifierKey } from "../ui/index.ts";

/** A control that Space presses; within the lightbox of a video these are its buttons. */
const SPACE_PRESSED_CONTROL_SELECTOR = "button";

/**
 * Whether a key pressed in the lightbox of a video is the space bar that starts or stops playing, as outside it. An
 * open dialog holds the commands' keys (`commands/binding.ts`), so the lightbox asks here. A focused button keeps
 * Space: the cross closes, “Abspielen” plays. No for a key held down, with a modifier, or already dealt with.
 */
export function isPlaybackSpaceKeyDown(event: KeyboardEvent<HTMLElement>): boolean {
  if (event.key !== " " || hasModifierKey(event) || event.repeat || event.defaultPrevented) return false;
  return (event.target as HTMLElement).closest(SPACE_PRESSED_CONTROL_SELECTOR) === null;
}
