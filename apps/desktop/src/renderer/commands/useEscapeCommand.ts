/**
 * Commands on Esc: Esc belongs to whatever lies on top (an open dialog, menu, popover or tooltip) before a command of
 * the page hears it. One press closes one thing.
 */
import { useEffect, useRef } from "react";
import type { Command } from "./define.ts";
import { useCommand } from "./useCommand.ts";

/**
 * Whatever lies on top of the page and takes Esc for itself: an open dialog, menu, popover or tooltip. A
 * `popover="manual"` does not close on Esc (the place of the messages, `ToastRegion`, is one), so it does not count.
 */
const OPEN_OVERLAY_SELECTOR = 'dialog[open], :popover-open:not([popover="manual"])';

/**
 * Defines what a command on Esc does while this component is open, like `useCommand`, but the key runs it only when
 * nothing lay on top as the key went down. What was open counts as the key goes down, because the browser may close a
 * menu or popover on that same key before the command hears it. A button that runs the command (`info.run`) is not
 * held back, even while its own tooltip is open.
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
      if (!escapePress.current?.wasOverlayOpen) handler();
    },
    enabled,
  );
}
