/**
 * Commands on Esc: Esc belongs to whatever lies on top (an open dialog, menu or popover) before a command of the page
 * hears it. One press closes one thing.
 */
import { useEffect, useEffectEvent, useRef } from "react";
import type { Command } from "./define.ts";
import { giveEscapePriorityTo, isEscapeBlockedByOverlay, isEscapeBlocked } from "./overlays.ts";
import { useCommand } from "./useCommand.ts";

/** Options of `useEscapeCommand`. */
interface EscapeCommandOptions {
  /** False while the command should not apply here. */
  enabled?: boolean;
  /**
   * Takes Esc before every other command on it and before the fields, whose own “Abbrechen” then waits for the next
   * press: for a mode laid over the page that one wants to leave from anywhere (the magnifier). What lies on top still
   * comes before it.
   */
  hasPriority?: boolean;
}

/**
 * Defines what a command on Esc does while this component is open, like `useCommand`, but the key runs it only when
 * nothing lay on top as the key went down. What was open counts as the key goes down, because the browser may close a
 * menu or popover on that same key before the command hears it. A tooltip does not block the command; it goes on
 * the same press (`hideTooltipOnEscape`). A button that runs the command (`info.run`) is never blocked.
 *
 * @param command The registered command whose key is `Escape`.
 * @param handler What happens when the command is triggered.
 */
export function useEscapeCommand(command: Command, handler: () => void, options: EscapeCommandOptions = {}): void {
  const enabled = options.enabled ?? true;
  const hasPriority = options.hasPriority ?? false;
  // Set while an Esc press is being handed out, `null` otherwise (also while a button runs the command).
  const escapePress = useRef<{ isBlocked: boolean } | null>(null);
  // Runs a command that has priority at once and ends the press there; for any other notes whether it is blocked.
  const handleEscapeKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.isComposing) return;
    if (hasPriority && !isEscapeBlockedByOverlay()) {
      event.preventDefault();
      event.stopImmediatePropagation();
      handler();
      return;
    }
    escapePress.current = { isBlocked: isEscapeBlocked() };
    // The key binding runs the command while the press is handed out; the note is for that press only.
    setTimeout(() => {
      escapePress.current = null;
    });
  });
  // Syncs a window listener with the command being enabled: before anything else hears Esc, it decides who takes it.
  useEffect(() => {
    if (!enabled) return;
    // Capture: before the field, menu or dialog and before the key binding of the command hear the key.
    window.addEventListener("keydown", handleEscapeKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", handleEscapeKeyDown, { capture: true });
  }, [enabled]);
  // Syncs the list of commands that have priority (outside React) with this one, so the others leave Esc to it.
  useEffect(
    () => (enabled && hasPriority ? giveEscapePriorityTo(command) : undefined),
    [command, enabled, hasPriority],
  );
  useCommand(
    command,
    () => {
      if (escapePress.current?.isBlocked) return;
      handler();
    },
    enabled,
  );
}
