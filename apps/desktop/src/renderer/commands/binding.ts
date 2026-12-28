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
import { isPlaybackKeyEvent } from "../../shared/playback-keys.ts";
import { getBoundKeysOn, isKeyInInputs, isSignCharacter, type Command, type KeyPlatform } from "./define.ts";
import { getOpenDialogs, hasDialogCommand } from "./dialogCommands.ts";
import { hideTooltipOnEscape, isPopoverOpen } from "./overlays.ts";

/** Labels of the system layout (key by position to character), `null` while not loaded. */
export type LayoutMap = ReadonlyMap<string, string> | null;

/** What a press of a key finds as it goes down, before anything on the page reacts to it. */
interface KeyPress {
  /** Whether a menu or popover is open that someone opened. */
  isPopoverOpen: boolean;
  openDialogs: readonly HTMLDialogElement[];
  /** `KeyboardEvent.key`: what the key types on the system's layout. */
  typedCharacter: string;
}

/** A menu has keys of its own while the focus is in it. */
const MENU_SELECTOR = "[role='menu']";

/**
 * Attributes for an element that moves by the arrow keys itself, or whose children do (the items on the tracks of the
 * time axis, the frame on the minimap, a handle that resizes a panel, a page that scrolls sideways): while the focus is
 * in it, commands on a bare arrow key wait, as they do for a slider or a tab. The library knows the controls of ARIA by
 * their role; this marks what has none of those roles.
 */
export const OWN_ARROW_KEYS_PROPS = { "data-own-arrow-keys": true } as const;

const OWN_ARROW_KEYS_SELECTOR = "[data-own-arrow-keys]";
/** An arrow key alone or with Shift; with Mod or Alt it is no key a control moves by. */
const BARE_ARROW_KEY_PATTERN = /^(Shift\+)?Arrow/;
/** A digit key by its position, alone or with Shift. */
const DIGIT_KEY_PATTERN = /^(Shift\+)?\[Digit[0-9]\]$/;
/** A digit as a key types it. */
const DIGIT_CHARACTER_PATTERN = /^[0-9]$/;
/** Where the focus lies when nothing of the page has it: `<main>` takes it when a page opens or is clicked. */
const PAGE_SELECTOR = "html, body, main";

/** The system the app runs on; determines what `Mod` means and what keys are called. */
export function getCurrentPlatform(): KeyPlatform {
  return detectPlatform() === "mac" ? "mac" : detectPlatform() === "windows" ? "windows" : "linux";
}

/**
 * Binds all command keys to the window and returns the function for unbinding. Every registered command is bound, even
 * if it does not currently apply: then the binding does not fire and the key stays with the browser. Nor does it fire
 * while a dialog is open that does not name the command (`getDialogCommandsProps`) or a menu has the focus, for a
 * command of a room while a popover is open, while the focused element has a use for the key itself
 * (`isKeyBlockedByFocus`), or where a digit key types something else that counts
 * (`isKeyBlockedByTypedCharacter`). Registration in `define.ts` rules out overlaps.
 *
 * The keys that play and skip (`PLAYBACK_KEYS`) never go on to the browser, even where nothing can be played.
 */
export function bindKeys(commands: readonly Command[], platform: KeyPlatform = getCurrentPlatform()): () => void {
  // Replaced as a whole with every press.
  let keyPress: KeyPress = { isPopoverOpen: false, openDialogs: [], typedCharacter: "" };
  // Asked once per press and not once per bound key, because the question walks the whole page (`isPopoverOpen`).
  const hideTooltipAndNoteKeyPress = (event: KeyboardEvent) => {
    hideTooltipOnEscape(event);
    keyPress = { isPopoverOpen: isPopoverOpen(), openDialogs: getOpenDialogs(), typedCharacter: event.key };
  };
  const isCommandBlockedByPopover = (command: Command) =>
    keyPress.isPopoverOpen && command.scope !== "app" && !command.appliesOverPopover;
  // Also those open as the key went down: a dialog may close on that key before the command hears it.
  const isCommandBlockedByDialog = (command: Command) =>
    [...keyPress.openDialogs, ...getOpenDialogs()].some((dialog) => !hasDialogCommand(dialog, command));
  const isKeyBlocked = (command: Command, key: string) =>
    isMenuFocused() ||
    isCommandBlockedByDialog(command) ||
    isCommandBlockedByPopover(command) ||
    isKeyBlockedByFocus(key) ||
    isKeyBlockedByTypedCharacter(key, keyPress.typedCharacter);
  // First, so it runs before the library's own listener on the window.
  window.addEventListener("keydown", hideTooltipAndNoteKeyPress, { capture: true });
  // On the window, so it comes after the commands, which the library binds to the document.
  window.addEventListener("keydown", blockBrowserDefaultForPlaybackKey);
  const manager = getHotkeyManager();
  const registerKey = (command: Command, key: string, options: { enabled: () => boolean; ignoreInputs: boolean }) =>
    manager.register(key as RegisterableHotkey, () => void runCommand(command), {
      platform,
      ...options,
      // A held key fires once until it is let go (`CommandInput.ignoresKeyRepeat`).
      requireReset: command.ignoresKeyRepeat === true,
      // One key may serve commands of two scopes that never apply at once (Esc in “Material” and in “Zeitachse”);
      // `findConflicts` in `define.ts` rules out overlaps that nobody meant, and `enabled` lets only the active one
      // run.
      conflictBehavior: "allow",
    });
  const handles = commands.flatMap((command) => [
    ...getBoundKeysOn(command, platform).map((key) =>
      registerKey(command, key, {
        enabled: () => isActive(command) && !isKeyBlocked(command, key),
        // Not the library's "auto": that lets every key with Ctrl or Cmd through, and Ctrl+Z in a text field would
        // then undo a step of the project instead of the typing.
        ignoreInputs: !isKeyInInputs(command, key),
      }),
    ),
    ...(command.keysInDialog ?? []).map((key) =>
      registerKey(command, key, {
        enabled: () => keyPress.openDialogs.length > 0 && isActive(command) && !isKeyBlocked(command, key),
        ignoreInputs: true,
      }),
    ),
  ]);
  return () => {
    window.removeEventListener("keydown", hideTooltipAndNoteKeyPress, { capture: true });
    window.removeEventListener("keydown", blockBrowserDefaultForPlaybackKey);
    for (const handle of handles) handle.unregister();
  };
}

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
 * Whether a menu has the focus, so the commands' keys wait. Keys within text fields, on buttons and in the navigation
 * of menus the library leaves to the control already (`ignoreInputs`); Esc has `useEscapeCommand`.
 */
function isMenuFocused(): boolean {
  return document.activeElement?.closest(MENU_SELECTOR) != null;
}

/**
 * Keeps the keys that play and skip from the browser where no command took them: F4 would open the list of a `<select>`
 * or the calendar of a date field in a room without anything to play, and play in the next.
 */
function blockBrowserDefaultForPlaybackKey(event: KeyboardEvent): void {
  if (isPlaybackKeyEvent(event)) event.preventDefault();
}

/**
 * Whether the focused element blocks this key for the commands: a bare arrow key where something moves by it
 * (`OWN_ARROW_KEYS_PROPS`), and a bare Enter anywhere but on the page itself. Whoever has a switch, a slider or a
 * scrolling area in focus means that by Enter, not a command that happens to apply; buttons and links the library
 * leaves Enter to already.
 */
function isKeyBlockedByFocus(key: string): boolean {
  const focusedElement = document.activeElement;
  if (key === "Enter") return focusedElement !== null && !focusedElement.matches(PAGE_SELECTOR);
  return BARE_ARROW_KEY_PATTERN.test(key) && focusedElement?.closest(OWN_ARROW_KEYS_SELECTOR) != null;
}

/**
 * Whether the character a digit key types counts instead of the key's position and so blocks a command on that
 * position: without Shift where the key types a sign commands take (`isSignCharacter`), with Shift where it types no
 * digit. On AZERTY the key 6 types “-” and only with Shift “6”: then “-” zooms and Shift and the key are the digit, as
 * in Firefox and as TanStack Hotkeys itself reads `Mod+6`. Where the digit is typed without Shift, Shift and the key
 * are not the digit.
 */
function isKeyBlockedByTypedCharacter(key: string, typedCharacter: string): boolean {
  if (!DIGIT_KEY_PATTERN.test(key)) return false;
  const isWithShift = key.startsWith("Shift+");
  return isWithShift ? !DIGIT_CHARACTER_PATTERN.test(typedCharacter) : isSignCharacter(typedCharacter);
}
