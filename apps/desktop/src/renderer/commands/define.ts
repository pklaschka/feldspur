/**
 * Registering commands: name, key and the scope in which they apply. The registration is a fixed list per module and
 * needs no React, so that the “Alle Tasten” (all keys) sheet, the cheat sheet and the layout test
 * (`apps/desktop/test/commands-layouts.test.ts`) can read it. What a command does is attached by the component
 * currently open (`useCommand.ts`).
 *
 * Every key says how it is meant: as a character (`Mod+Z`, the letter wherever it is) or as a position (`Mod+[Digit1]`,
 * the key at this place on the keyboard, named after `KeyboardEvent.code`). `Mod` is Ctrl, on the Mac the Command key.
 */
import { createBugError } from "@feldspur/core/errors";
import type { MessageDescriptor } from "@lingui/core";

/**
 * Where a command applies: `app` everywhere, otherwise the name of the module registering it (such as
 * `rooms/timeline`).
 */
export type CommandScope = "app" | (string & {});

/** What a module specifies for a command when registering it. */
export interface CommandInput {
  /** Name for button, tooltip and the “Alle Tasten” (all keys) sheet; translated when displayed. */
  label: MessageDescriptor;
  /** Keys; the first one is displayed. Empty: command without a key. */
  keys: readonly string[];
  /** Further keys that are only customary on one system (such as Ctrl Y for “Redo” on Windows). */
  extraKeys?: Partial<Record<KeyPlatform, readonly string[]>>;
  /** Also applies while typing in a text field. If not set, text input takes precedence. */
  inInputs?: boolean;
  /**
   * Runs once per press: a key held down does not repeat it until all its keys were let go. For commands that store
   * something and move on (“Festhalten und weiter”), where a held key would settle point after point, and for switches
   * (play and pause), which would flicker.
   */
  ignoresKeyRepeat?: boolean;
  /**
   * One of a series of like keys (the digits 1 to 9 for the device tracks of the preview). Such a command has no row
   * of its own on the “Alle Tasten” (all keys) sheet, where the room tells of the series in one row
   * (`RoomEntry.keySheetHint`), and no entry in the application menu.
   */
  isOneOfKeySeries?: boolean;
}

/** A registered command with id and scope. */
export interface Command extends CommandInput {
  /** Unique across the whole app: `<scope>.<name>`. */
  id: string;
  scope: CommandScope;
}

/** Two commands (`ids`) that take the same key (`key`) in the same scope. */
export interface KeyConflict {
  key: string;
  ids: [string, string];
}

/**
 * The operating systems by which keys can differ, each with what stands between the keys of a combination when it is
 * written out (`⇧⌘Z` on the Mac, `Strg+Umschalt+Z` elsewhere).
 */
export const KEY_JOINER = {
  /** macOS: Cmd where the others have Ctrl. */
  mac: "",
  /** Windows: Ctrl; may add keys customary only there (such as Ctrl Y for “Redo”). */
  windows: "+",
  /** Linux desktops: Ctrl, like Windows; extra keys are set apart from Windows'. */
  linux: "+",
} as const satisfies Record<string, string>;

/** Operating system by which keys can differ. */
export type KeyPlatform = keyof typeof KEY_JOINER;

const MODIFIERS = new Set(["Mod", "Shift", "Alt"]);
/** Named keys that are directly reachable at the same place on every layout. */
const NAMED_KEYS =
  /^(Enter|Escape|Space|Tab|Backspace|Delete|Home|End|PageUp|PageDown|Arrow(Up|Down|Left|Right)|F([1-9]|1[0-2]))$/;
const PHYSICAL_KEY = /^\[(Key[A-Z]|Digit[0-9]|Comma|Period|Semicolon|Quote|Slash|Minus|Equal|Backquote)\]$/;

/**
 * Checks a key against the rules for keyboard layouts and returns the reason if it does not work. As characters only
 * letters and named keys are allowed: digits and punctuation lie behind Shift or AltGr depending on the layout (on
 * AZERTY, for instance, all digits) and therefore must be given as a position.
 */
export function findKeyProblem(binding: string): string | null {
  const parts = binding.split("+");
  const key = parts.pop() ?? "";
  const unknown = parts.find((part) => !MODIFIERS.has(part));
  if (unknown) return `“${unknown}” is not an allowed modifier key (Mod, Shift, Alt)`;
  if (new Set(parts).size !== parts.length) return "a modifier key appears twice";
  if (/^[A-Z]$/.test(key) || NAMED_KEYS.test(key) || PHYSICAL_KEY.test(key)) {
    const bare = parts.every((part) => part === "Shift");
    if (bare && /^[A-Z]$/.test(key)) return "a letter without Mod or Alt would trigger while typing";
    return null;
  }
  if (/^[0-9]$/.test(key)) return `give the digit as a position: [Digit${key}]`;
  return `“${key}” is neither a letter nor a named key; give punctuation as a position, such as [Slash]`;
}

/**
 * Registers the commands of a scope. Throws when the module loads if a key violates the rules or is assigned twice in
 * the same scope; overlaps between scopes are checked by `findConflicts`.
 */
export function defineCommands<const T extends Record<string, CommandInput>>(
  scope: CommandScope,
  inputs: T,
): { readonly [K in keyof T & string]: Command } {
  const commands: Record<string, Command> = {};
  for (const [name, input] of Object.entries(inputs)) {
    const commandId = `${scope}.${name}`;
    for (const key of getAllKeys(input)) {
      const problem = findKeyProblem(key);
      if (problem) throw createBugError("renderer/commands", `Befehl ${commandId}, Taste ${key}: ${problem}`);
    }
    commands[name] = { ...input, id: commandId, scope };
  }
  const clash = findConflicts(Object.values(commands))[0];
  if (clash)
    throw createBugError("renderer/commands", `key ${clash.key} is assigned twice: ${clash.ids.join(" and ")}`);
  return commands as { readonly [K in keyof T & string]: Command };
}

/** The keys of a command on one system, the displayed one first. */
export function getKeysOn(command: CommandInput, platform: KeyPlatform): readonly string[] {
  return [...command.keys, ...(command.extraKeys?.[platform] ?? [])];
}

/**
 * Keys that two commands take at once. Two commands collide if they are in the same scope or one of them applies
 * everywhere; two rooms may assign the same key differently because both are never open at once. Whether a character
 * and a position mean the same key on a particular layout is checked by the layout test.
 */
export function findConflicts(commands: readonly Command[]): KeyConflict[] {
  const seen = new Map<string, Command[]>();
  const conflicts: KeyConflict[] = [];
  for (const command of commands) {
    for (const key of new Set(getAllKeys(command).map(normalizeBinding))) {
      const others = seen.get(key) ?? [];
      for (const other of others) {
        const overlap = other.scope === command.scope || other.scope === "app" || command.scope === "app";
        if (overlap) conflicts.push({ key, ids: [other.id, command.id] });
      }
      seen.set(key, [...others, command]);
    }
  }
  return conflicts;
}

/** All keys of a command across all systems. */
function getAllKeys(command: CommandInput): string[] {
  return [...command.keys, ...Object.values(command.extraKeys ?? {}).flat()];
}

/** Modifier keys in a fixed order so that `Shift+Mod+Z` and `Mod+Shift+Z` are recognised as equal. */
function normalizeBinding(binding: string): string {
  const parts = binding.split("+");
  const key = parts.pop() ?? "";
  return [...parts.toSorted(), key].join("+");
}
