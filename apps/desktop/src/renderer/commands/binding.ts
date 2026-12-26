/**
 * Binds the commands' keys to the window and labels them. The only file that knows TanStack Hotkeys (lint:
 * `feldspur/library-homes`); the library is still a pre-release and should be replaceable in this one place. It
 * evaluates character and position, falls back to the US position on layouts without Latin letters and triggers nothing
 * during input with a dead key or input method (IME).
 */
import {
  detectPlatform,
  formatForAria,
  formatForDisplay,
  getHotkeyManager,
  getKeyboardLayoutStore,
  loadKeyboardLayout,
  type RegisterableHotkey,
} from "@tanstack/hotkeys";
import { isActive, runCommand } from "./active.ts";
import { getKeysOn, type Command, type KeyPlatform } from "./define.ts";
import { hideTooltipOnEscape } from "./overlays.ts";

/** The system the app runs on; determines what `Mod` means and what keys are called. */
export function getCurrentPlatform(): KeyPlatform {
  return detectPlatform() === "mac" ? "mac" : detectPlatform() === "windows" ? "windows" : "linux";
}

/** A menu has keys of its own while the focus is in it. */
const MENU_SELECTOR = "[role='menu']";

/**
 * Binds all command keys to the window and returns the function for unbinding. Every registered command is bound, even
 * if it does not currently apply: then the binding does not fire and the key stays with the browser. Nor does it fire
 * while a dialog is open or a menu has the focus. Registration in `define.ts` rules out overlaps.
 */
export function bindKeys(commands: readonly Command[], platform: KeyPlatform = getCurrentPlatform()): () => void {
  // First, so it runs before the library's own listener on the window.
  window.addEventListener("keydown", hideTooltipOnEscape, { capture: true });
  const manager = getHotkeyManager();
  const handles = commands.flatMap((command) =>
    getKeysOn(command, platform).map((key) =>
      manager.register(key as RegisterableHotkey, () => void runCommand(command), {
        platform,
        enabled: () => isActive(command) && !isKeyHeldByOverlay(),
        // Not the library's "auto": that lets every key with Ctrl or Cmd through, and Ctrl+Z in a text field would
        // then undo a step of the project instead of the typing.
        ignoreInputs: !command.inInputs,
        // A held key fires once until it is let go (`CommandInput.ignoresKeyRepeat`).
        requireReset: command.ignoresKeyRepeat === true,
        // One key may serve commands of two scopes that never apply at once (Esc in “Material” and in “Zeitachse”);
        // `findConflicts` in `define.ts` rules out real overlaps, and `enabled` lets only the active one run.
        conflictBehavior: "allow",
      }),
    ),
  );
  return () => {
    window.removeEventListener("keydown", hideTooltipOnEscape, { capture: true });
    for (const handle of handles) handle.unregister();
  };
}

/** Labels of the system layout (key by position to character), `null` while not loaded. */
export type LayoutMap = ReadonlyMap<string, string> | null;

/** Loads the system's layout and reports changes; shaped for `useSyncExternalStore`. */
export function subscribeLayout(listener: () => void): () => void {
  const stop = loadKeyboardLayout();
  const subscription = getKeyboardLayoutStore().subscribe(listener);
  return () => {
    subscription.unsubscribe();
    stop();
  };
}

/** The keyboard layout as the browser currently reports it (key position to character). */
export function getCurrentLayout(): LayoutMap {
  return getKeyboardLayoutStore().state;
}

/**
 * The keys of a shortcut one by one, as they appear on the person's keyboard: `["Ctrl", "Shift", "Z"]`, with symbols on
 * the Mac. Modifier keys come back in the library's notation; `label.ts` translates them.
 */
export function getKeyParts(key: string, platform: KeyPlatform, layout: LayoutMap): string[] {
  return formatForDisplay(key as RegisterableHotkey, {
    platform,
    parts: true,
    ...(layout ? { layoutMap: layout } : {}),
  }) as string[];
}

/** Value for `aria-keyshortcuts`. */
export function getAriaKeys(key: string, platform: KeyPlatform, layout: LayoutMap): string | undefined {
  return formatForAria(key as RegisterableHotkey, { platform, ...(layout ? { layoutMap: layout } : {}) });
}

/**
 * Whether a dialog is open or a menu has the focus, so the commands' keys wait. Keys within text fields, on buttons
 * and in the navigation of menus the library leaves to the control already (`ignoreInputs`); Esc has
 * `useEscapeCommand`.
 */
function isKeyHeldByOverlay(): boolean {
  return isDialogOpen() || document.activeElement?.closest(MENU_SELECTOR) != null;
}

/**
 * Whether a dialog is open: it makes the page behind it unreachable, so the page's commands wait. Asked through the
 * list of dialogs the browser keeps, not through a selector: one key press asks once per bound key, and a selector
 * walks the whole page each time. With thousands of rows on it (a long transcript) that took longer than a frame per
 * typed character.
 */
function isDialogOpen(): boolean {
  for (const dialog of document.getElementsByTagName("dialog")) if (dialog.open) return true;
  return false;
}
