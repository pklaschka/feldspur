/**
 * The space bar in the room “Zeitachse”: it plays and stops, as in every editor with a time axis. A focused control
 * that Space presses or types into keeps it (a switch, a menu, a field), with two exceptions where pressing would
 * get in the way of playing: the items on the tracks, which one clicks to listen there, and the play button itself.
 * On those, Space only plays; Enter presses them.
 */
import type { KeyboardEvent } from "react";

/** Marks a control on which Space plays instead of pressing it. */
export const SPACE_PLAYS_ATTRIBUTE = "data-space-plays";

/** Controls that Space presses, opens or types into. */
const TAKES_SPACE_SELECTOR =
  'button, a[href], summary, select, input, textarea, [contenteditable], [role="button"], [role="menuitem"], [role="option"], [role="switch"], [role="checkbox"], [role="radio"], [role="tab"]';

/** Whether the focused control keeps the space bar to itself, so that it must not start or stop playing. */
export function isSpaceTakenByFocus(): boolean {
  const focused = document.activeElement;
  return focused !== null && focused.matches(TAKES_SPACE_SELECTOR) && !focused.hasAttribute(SPACE_PLAYS_ATTRIBUTE);
}

/** Whether a key event is the space bar on a control on which it plays. */
const isSpaceOnPlayingControl = (event: KeyboardEvent<HTMLElement>) =>
  event.key === " " && (event.target as HTMLElement).hasAttribute(SPACE_PLAYS_ATTRIBUTE);

/**
 * For `onKeyDownCapture` of the room: Space on a control on which it plays starts or stops playing. The window's
 * key binding leaves Space to a focused button, so the room takes it up here.
 *
 * @param togglePlayback Runs the command.
 */
export function playOnSpace(event: KeyboardEvent<HTMLElement>, togglePlayback: () => void): void {
  if (!isSpaceOnPlayingControl(event) || event.repeat) return;
  event.preventDefault();
  togglePlayback();
}

/**
 * For `onKeyUpCapture` of the room: keeps Space from pressing a control on which it plays. A browser presses a
 * button when Space is let go; without this the press would follow the playing.
 */
export function keepSpaceFromPressing(event: KeyboardEvent<HTMLElement>): void {
  if (isSpaceOnPlayingControl(event)) event.preventDefault();
}
