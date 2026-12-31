import { useEffect, type RefObject } from "react";
import { isOverlayOpen } from "../../commands/index.ts";
import { focusByAttribute, NEW_TRANSCRIPT_LINE_TEXT_FIELD_ATTRIBUTE } from "./textFields/focusTargets.ts";

/** Where typed text already has a place, or a key means something of its own. */
const TYPING_TARGET_SELECTOR =
  "input:not([type='checkbox'], [type='radio'], [type='range']), textarea, select, [contenteditable], dialog, [role='menu']";

/**
 * Lets one start typing a new line without a click into its field (“Einfach lostippen”).
 *
 * @param roomRef The room; its row for new lines takes the text.
 * @param isRecordingOpen Whether the room shows a recording; without one there is no row to type into.
 */
export function useTypingIntoNewTranscriptLine(roomRef: RefObject<HTMLElement | null>, isRecordingOpen: boolean): void {
  // Syncs the keyboard with the row for new lines. Heard at the window: after a click on an empty area the focus is on
  // the page around the room, where a handler of the room gets nothing.
  useEffect(() => {
    if (!isRecordingOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (roomRef.current) focusNewTranscriptLineOnTyping(event, roomRef.current);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [roomRef, isRecordingOpen]);
}

/**
 * “Einfach lostippen”: a printable character typed while the focus is in no text field moves the focus into the row for
 * new lines, where the character then lands (the browser types it into whatever has the focus once the key's
 * handlers are through). Controls that take no letters (a switch, the waveform one has just clicked) do not hold it
 * up; neither does the empty area around the room, where a click beside everything leaves the focus. No command of the
 * register: bare letters are not allowed there. The space bar stays with buttons and links, keys with Ctrl, ⌘ or Alt
 * with their commands.
 */
function focusNewTranscriptLineOnTyping(event: KeyboardEvent, room: HTMLElement): void {
  if (event.defaultPrevented || event.isComposing) return;
  if (event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1 || event.key === " ") return;
  if (!(event.target instanceof Element) || event.target.closest(TYPING_TARGET_SELECTOR)) return;
  // Bar and header are no part of the room: a letter on one of their buttons writes nothing.
  if (!room.contains(event.target) && !event.target.contains(room)) return;
  // Asked last: it looks through the whole page, too much for every key typed beside thousands of lines.
  if (isOverlayOpen()) return;
  focusByAttribute(NEW_TRANSCRIPT_LINE_TEXT_FIELD_ATTRIBUTE);
}
