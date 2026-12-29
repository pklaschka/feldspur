/**
 * What lies on top of the page as Esc is pressed. Esc belongs to it before a command of the page hears it; only a
 * tooltip gives way, since no one opened it.
 */
import type { Command } from "./define.ts";

/**
 * Whatever lies on top of the page and takes Esc for itself: an open dialog, menu or popover. Two do not count: a
 * `popover="manual"` does not close on Esc (the place of the messages, `ToastRegion`, is one), and a tooltip
 * (`popover="hint"`) came by itself because the pointer rests on a control. After a click on “Abspielen” its tooltip is
 * always open, and the keys must work all the same.
 */
const OPEN_POPOVER_SELECTOR = ':popover-open:not([popover="manual"], [popover="hint"])';
const OPEN_OVERLAY_SELECTOR = `dialog[open], ${OPEN_POPOVER_SELECTOR}`;

/**
 * Attributes for a `popover="hint"` that Esc closes before a command of the page hears it: more than a tooltip, such as
 * the larger preview of a picture. It blocks Esc alone; the other keys of the room still work behind it.
 */
export const OWN_ESCAPE_PROPS = { "data-own-escape": true } as const;

const OPEN_WITH_OWN_ESCAPE_SELECTOR = "[data-own-escape]:popover-open";
/** The tooltip shown right now. */
const OPEN_TOOLTIP_SELECTOR = '[popover="hint"]:popover-open:not([data-own-escape])';

/** Commands that take Esc before every other one while they are enabled (`giveEscapePriorityTo`). */
const commandsWithEscapePriority = new Set<Command>();

/**
 * Puts the open tooltip away as Esc goes down, unless something is open that takes the key
 * (`isEscapeBlockedByOverlay`): one press closes one thing. Has to hear the key before the library that binds the keys:
 * that one looks for open popovers of any kind and would leave Esc to the browser, which only closes the tooltip.
 */
export function hideTooltipOnEscape(event: KeyboardEvent): void {
  if (event.key !== "Escape" || isEscapeBlockedByOverlay()) return;
  document.querySelector<HTMLElement>(OPEN_TOOLTIP_SELECTOR)?.hidePopover();
}

/**
 * Lets a command have Esc before every other command and before the fields of the page (`useEscapeCommand` with
 * `hasPriority`), until the function returned is called.
 */
export function giveEscapePriorityTo(command: Command): () => void {
  commandsWithEscapePriority.add(command);
  return () => commandsWithEscapePriority.delete(command);
}

/**
 * Whether Esc belongs to something other than an ordinary command or state of the page: to what lies on top, or to a
 * command that has priority. For whoever listens to Esc without a command; a command asks through `useEscapeCommand`.
 */
export function isEscapeBlocked(): boolean {
  return isEscapeBlockedByOverlay() || commandsWithEscapePriority.size > 0;
}

/** Whether something is open that Esc closes before a command of the page hears it. */
export function isEscapeBlockedByOverlay() {
  return isOverlayOpen() || document.querySelector(OPEN_WITH_OWN_ESCAPE_SELECTOR) !== null;
}

/** Whether a dialog, menu or popover lies on the page that someone opened. */
export function isOverlayOpen() {
  return document.querySelector(OPEN_OVERLAY_SELECTOR) !== null;
}

/**
 * Whether a menu or popover is open that someone opened, on the page or in a dialog; the room's keys wait behind it.
 */
export function isPopoverOpen() {
  return document.querySelector(OPEN_POPOVER_SELECTOR) !== null;
}
