/**
 * Commands on Esc: Esc belongs to whatever lies on top (an open dialog, menu or popover) before a command of the page
 * hears it. One press closes one thing.
 */
import { useEffect, useRef } from "react";
import type { Command } from "./define.ts";
import { useCommand } from "./useCommand.ts";

/**
 * Whatever lies on top of the page and takes Esc for itself: an open dialog, menu or popover. Two do not count: a
 * `popover="manual"` does not close on Esc (the place of the messages, `ToastRegion`, is one), and a tooltip
 * (`popover="hint"`) was not opened by the person but came by itself because the pointer rests on a control. After a
 * click on “Abspielen” its tooltip is always open, and Esc must pause all the same.
 */
const OPEN_OVERLAY_SELECTOR = 'dialog[open], :popover-open:not([popover="manual"], [popover="hint"])';

/** The tooltip shown right now: Esc puts it away along with what the command does. */
const OPEN_TOOLTIP_SELECTOR = '[popover="hint"]:popover-open';

/**
 * Defines what a command on Esc does while this component is open, like `useCommand`, but the key runs it only when
 * nothing lay on top as the key went down. What was open counts as the key goes down, because the browser may close a
 * menu or popover on that same key before the command hears it. A tooltip does not hold the command back; it goes on
 * the same press. A button that runs the command (`info.run`) is never held back.
 *
 * @param command The registered command whose key is `Escape`.
 * @param handler What happens when the command is triggered.
 * @param enabled False while the command should not apply here.
 */
export function useEscapeCommand(command: Command, handler: () => void, enabled = true): void {
  // Set while an Esc press is being handed out, `null` otherwise (also while a button runs the command).
  const escapePress = useRef<{ wasOverlayOpen: boolean } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const noteOverlayAtEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      escapePress.current = { wasOverlayOpen: document.querySelector(OPEN_OVERLAY_SELECTOR) !== null };
      // The key binding runs the command while the press is handed out; the note is for that press only.
      setTimeout(() => {
        escapePress.current = null;
      });
    };
    // Capture: before the menu or dialog and before the key binding of the command hear the key.
    window.addEventListener("keydown", noteOverlayAtEscape, { capture: true });
    return () => window.removeEventListener("keydown", noteOverlayAtEscape, { capture: true });
  }, [enabled]);
  useCommand(
    command,
    () => {
      if (escapePress.current?.wasOverlayOpen) return;
      // The key binding keeps the key from the browser, which would otherwise close the tooltip on it.
      if (escapePress.current) document.querySelector<HTMLElement>(OPEN_TOOLTIP_SELECTOR)?.hidePopover();
      handler();
    },
    enabled,
  );
}
