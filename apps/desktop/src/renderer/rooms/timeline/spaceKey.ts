/**
 * The space bar in the room “Zeitachse”: it plays and stops, as in every editor with a time axis. A focused control
 * that Space presses or types into keeps it (a switch, a menu, a field), with two exceptions where pressing would
 * get in the way of playing: the items on the tracks, which one clicks to listen there, and the play button itself.
 * On those, Space only plays; Enter presses them.
 *
 * Which focused control keeps Space is decided by the window's key binding (`commands/binding.ts`): it leaves Space
 * to every control that uses it, as the ARIA patterns say. The room only takes it back on the two exceptions.
 */
import type { KeyboardEvent } from "react";

/** Marks a control on which Space plays instead of pressing it. */
export const SPACE_PLAYS_ATTRIBUTE = "data-space-plays";

/**
 * The keydown handler of the room (`onKeyDownCapture`): Space on a control on which it plays starts or stops
 * playing. The window's key binding leaves Space to a focused button, so the room takes it up here.
 *
 * @param togglePlayback Runs the command.
 */
export function togglePlaybackOnSpaceKeyDown(event: KeyboardEvent<HTMLElement>, togglePlayback: () => void): void {
  if (!isSpaceThatPlays(event) || event.repeat) return;
  event.preventDefault();
  togglePlayback();
}

/**
 * The keyup handler of the room (`onKeyUpCapture`): keeps Space from pressing a control on which it plays. A
 * browser presses a button when Space is let go; without this the press would follow the playing.
 */
export function preventPressOnSpaceKeyUp(event: KeyboardEvent<HTMLElement>): void {
  if (isSpaceThatPlays(event)) event.preventDefault();
}

/** Whether a key event is the space bar, without Ctrl, Cmd or Alt, on a control on which it plays. */
function isSpaceThatPlays(event: KeyboardEvent<HTMLElement>) {
  return (
    event.key === " " &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey &&
    (event.target as HTMLElement).hasAttribute(SPACE_PLAYS_ATTRIBUTE)
  );
}
