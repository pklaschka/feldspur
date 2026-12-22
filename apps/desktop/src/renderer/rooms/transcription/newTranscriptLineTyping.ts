import type { KeyboardEvent } from "react";
import { focusByAttribute, NEW_TRANSCRIPT_LINE_TEXT_FIELD_ATTRIBUTE } from "./focusTargets.ts";

/** Where typed text already has a place, or a key means something of its own. */
const TYPING_TARGET_SELECTOR =
  "input:not([type='checkbox'], [type='radio'], [type='range']), textarea, select, [contenteditable], dialog, [role='menu']";

/**
 * “Einfach lostippen”: a printable character typed while the focus is in no text field moves the focus into the row for
 * new lines, where the character then lands (the browser types it into whatever has the focus once the key's
 * handlers are through). Controls that take no letters (a switch, the waveform one has just clicked) do not hold it
 * up. No command of the register: bare letters are not allowed there. The space bar stays with
 * buttons and links, keys with Ctrl, ⌘ or Alt with their commands.
 */
export function focusNewTranscriptLineOnTyping(event: KeyboardEvent<HTMLElement>): void {
  if (event.defaultPrevented || event.nativeEvent.isComposing) return;
  if (event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1 || event.key === " ") return;
  if (event.target instanceof Element && event.target.closest(TYPING_TARGET_SELECTOR)) return;
  focusByAttribute(NEW_TRANSCRIPT_LINE_TEXT_FIELD_ATTRIBUTE);
}
