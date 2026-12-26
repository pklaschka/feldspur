/**
 * The two hooks through which components deal with commands: `useCommand` attaches the handler while the component is
 * open, `useCommandInfo` gives a button the name, key and whether the command currently applies.
 */
import { useLingui } from "@lingui/react";
import { useEffect, useEffectEvent, useSyncExternalStore } from "react";
import { attachHandler, isActive, runCommand, subscribeActive } from "./active.ts";
import { getAriaKeys, getCurrentLayout, getCurrentPlatform, subscribeLayout } from "./binding.ts";
import { getKeysOn, type Command } from "./define.ts";
import { formatKeyLabel, getKeyLabelParts } from "./label.ts";

/** What a button or menu entry shows of its command: name and key in the UI language. */
export interface CommandInfo {
  /** Translated name. */
  label: string;
  /** Label of the key as one text (“Strg+K”), `undefined` for commands without a key. */
  keys: string | undefined;
  /** The same keys one by one (“Strg”, “K”), for `<Kbd keys>`; `undefined` for commands without a key. */
  keyParts: readonly string[] | undefined;
  /** Value for `aria-keyshortcuts`. */
  ariaKeys: string | undefined;
  /** Whether the command currently applies; otherwise a button is greyed out. */
  active: boolean;
  /**
   * Triggers the command like its key: calls the function registered with `useCommand`; without one nothing happens.
   */
  run: () => void;
}

/**
 * Defines what a command does while this component is open.
 *
 * `useCommand` runs nothing. It registers `handler` with the command, and `handler` only runs when someone triggers the
 * command: with its key (the key binding from `bindKeys` then calls `runCommand`) or with a button that calls
 * `info.run` from `useCommandInfo`. Both ways end up at the same function, namely `handler` from the most recently
 * opened component currently holding the command.
 *
 * Without a registered function the command does not apply: the key stays with the browser, and `info.active` is false.
 * That happens when the component closes or `enabled` is false. `handler` may change on every render (new values in the
 * closure); the newest version always runs.
 *
 * @param command The registered command (from `defineCommands`).
 * @param handler What happens when triggered. Not called during render, only when triggered.
 * @param enabled False while the command should not apply here (such as at the end of a range).
 *
 * @example
 * ```tsx
 * // rooms/timeline/commands.ts: register the command once, with name and key
 * export const TIMELINE_COMMANDS = defineCommands("rooms/timeline", {
 *   zoomIn: { label: msg`Hineinzoomen`, keys: ["Mod+[Equal]"] }, // punctuation only as a position (README)
 * });
 *
 * // rooms/timeline/Room.tsx
 * function TimelineRoom() {
 *   const [zoom, setZoom] = useState(1);
 *
 *   // This is what “Hineinzoomen” (zoom in) does while this room is open, and only up to level 64.
 *   const zoomIn = () => setZoom(zoom * 2);
 *   useCommand(TIMELINE_COMMANDS.zoomIn, zoomIn, zoom < 64);
 *
 *   // The button does not call `zoomIn` directly but `info.run`: that way button and key are guaranteed to do
 *   // the same, and the button is greyed out when the command does not apply.
 *   const info = useCommandInfo(TIMELINE_COMMANDS.zoomIn);
 *   return (
 *     <button onClick={info.run} disabled={!info.active} aria-keyshortcuts={info.ariaKeys} title={info.keys}>
 *       {info.label}
 *     </button>
 *   );
 * }
 * // Ctrl + plus key or a click on the button: both call `zoomIn`.
 * ```
 */
export function useCommand(command: Command, handler: () => void, enabled = true): void {
  // Always the newest version of `handler`, without re-registering the command on every render.
  const run = useEffectEvent(handler);
  // Register on open (and when `enabled` becomes true), remove again on close.
  useEffect(() => {
    if (!enabled) return;
    return attachHandler(command, () => run());
  }, [command, enabled]);
}

/** What a button or menu entry needs to know about a command. */
export function useCommandInfo(command: Command): CommandInfo {
  const { i18n } = useLingui();
  const active = useSyncExternalStore(subscribeActive, () => isActive(command));
  const layout = useSyncExternalStore(subscribeLayout, getCurrentLayout);
  const platform = getCurrentPlatform();
  const key = getKeysOn(command, platform)[0];
  return {
    label: i18n._(command.label),
    keys: key ? formatKeyLabel(key, platform, layout, i18n) : undefined,
    keyParts: key ? getKeyLabelParts(key, platform, layout, i18n) : undefined,
    ariaKeys: key ? getAriaKeys(key, platform, layout) : undefined,
    active,
    run: () => void runCommand(command),
  };
}

/**
 * Labels of all keys of a command on this system, as printed on the person's keyboard; for the “Alle Tasten” (all
 * keys) sheet, which shows every key and not only the first.
 *
 * @returns One label per key, the one buttons show first; empty for a command without a key.
 */
export function useKeyLabels(command: Command): string[][] {
  const { i18n } = useLingui();
  const layout = useSyncExternalStore(subscribeLayout, getCurrentLayout);
  const platform = getCurrentPlatform();
  return getKeysOn(command, platform).map((key) => getKeyLabelParts(key, platform, layout, i18n));
}

/**
 * The keys of a shortcut one by one, as printed on the person's keyboard, for a key no command has: what the browser or
 * a control does with it (`Shift+Tab`, `Escape`, `Shift` with a click). For `<Kbd keys>`.
 *
 * @param key Written as in a registration (`define.ts`), or `Shift` alone.
 */
export function useKeyLabelParts(key: string): string[] {
  const { i18n } = useLingui();
  const layout = useSyncExternalStore(subscribeLayout, getCurrentLayout);
  return getKeyLabelParts(key, getCurrentPlatform(), layout, i18n);
}

/**
 * Which of the commands currently apply; for something that shows many commands at once, such as the application menu.
 *
 * @returns The ids of the applying commands, joined with `|`: a text, so that it only changes when the set does.
 */
export function useActiveIds(commands: readonly Command[]): string {
  return useSyncExternalStore(subscribeActive, () =>
    commands
      .filter(isActive)
      .map((command) => command.id)
      .join("|"),
  );
}
