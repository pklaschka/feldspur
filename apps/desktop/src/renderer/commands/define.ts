/**
 * Registering commands: name, key and the scope in which they apply. The registration is a fixed list per module and
 * needs no React, so that the “Alle Tasten” (all keys) sheet, the cheat sheet and the layout test
 * (`apps/desktop/test/commands-layouts.test.ts`) can read it. What a command does is attached by the component
 * currently open (`useCommand.ts`).
 *
 * Every key says how it is meant: as a character (`Mod+Z`, `+`, `?`: whatever key types it) or as a position
 * (`Mod+[Digit1]`, the key at this place on the keyboard, named after `KeyboardEvent.code`). `Mod` is Ctrl, on the Mac
 * the Command key.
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
  /**
   * Further keys that run the command but are named nowhere, because they only spare a hand movement: `=` beside `+`,
   * so that on a US keyboard the key that carries both works without Shift.
   */
  unshownKeys?: readonly string[];
  /**
   * Further keys that run the command only within a dialog that names it (`getDialogCommandsProps`), and not while a
   * button there has the focus: Space for the video in the lightbox, where the room itself types with Space. No label names
   * them.
   */
  keysInDialog?: readonly string[];
  /**
   * Also applies while typing in a text field: `true` with all its keys, or only with the keys listed (F4 plays there,
   * Space of the same command is typed). If not set, text input takes precedence.
   */
  inInputs?: boolean | readonly string[];
  /**
   * Runs once per press: a key held down does not repeat it until all its keys were let go. For commands that store
   * something and move on (“Festhalten und weiter”), where a held key would settle point after point, and for switches
   * (play and pause), which would flicker.
   */
  ignoresKeyRepeat?: boolean;
  /**
   * Applies while a popover is open, though the keys of the rooms wait then: for a command that acts on what the
   * popover shows (“Anker löschen” on the card of the anchor). Without effect on a command that applies everywhere,
   * which no popover blocks.
   */
  appliesOverPopover?: boolean;
  /**
   * One of a series of like keys (the digits 1 to 9 for the device tracks of the preview). Such a command has no row
   * of its own on the “Alle Tasten” (all keys) sheet, where the room tells of the series in one row (the `hint` of
   * `RoomEntry.keySheet`), and no entry in the application menu.
   */
  isOneOfKeySeries?: boolean;
}

/** A registered command with id and scope. */
export interface Command extends CommandInput {
  /** Unique across the whole app: `<scope>.<name>`. */
  id: string;
  scope: CommandScope;
}

/** Two commands (`ids`) that take the same key (`key`) and can apply at the same time. */
export interface KeyConflict {
  key: string;
  ids: [string, string];
}

/** Two commands that share a key on purpose, though their scopes overlap. */
export interface IntendedKeySharing {
  commands: readonly [Command, Command];
  /**
   * For humans only, no code reads it: explains what makes sure that only one of the two commands acts. Required, so
   * that whoever adds a pair has to think that through.
   */
  reason: string;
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
const NAMED_KEY_PATTERN =
  /^(Enter|Escape|Space|Tab|Backspace|Delete|Home|End|PageUp|PageDown|Arrow(Up|Down|Left|Right)|F([1-9]|1[0-2]))$/;
/**
 * Signs that may be given as a character, without a modifier: every layout types them, on the main keys or with Shift,
 * and the number pad types `+` and `-` too. As positions they would sit on whatever the layout has there (`´` and `ß`
 * on a German keyboard; `?` is Shift and `ß` there, Shift and `/` on a US one).
 */
const SIGN_CHARACTER_PATTERN = /^[+=?-]$/;
const PHYSICAL_KEY_PATTERN = /^\[(Key[A-Z]|Digit[0-9]|Comma|Period|Semicolon|Quote|Slash|Minus|Equal|Backquote)\]$/;

/**
 * Checks a key against the rules for keyboard layouts and returns the reason if it does not work. As characters only
 * letters, named keys and, without a modifier, the signs `+`, `-`, `=` and `?` are allowed: digits and other
 * punctuation lie behind Shift or AltGr depending on the layout (on AZERTY, for instance, all digits) and therefore
 * must be given as a position.
 */
export function findKeyProblem(binding: string): string | null {
  if (isSignCharacter(binding)) return null;
  const parts = binding.split("+");
  const key = parts.pop() ?? "";
  const unknown = parts.find((part) => !MODIFIERS.has(part));
  if (unknown) return `“${unknown}” is not an allowed modifier key (Mod, Shift, Alt)`;
  if (new Set(parts).size !== parts.length) return "a modifier key appears twice";
  if (/^[A-Z]$/.test(key) || NAMED_KEY_PATTERN.test(key) || PHYSICAL_KEY_PATTERN.test(key)) {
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

/** Whether a character is one of the signs `+`, `-`, `=` and `?`, which commands take as a character. */
export function isSignCharacter(character: string): boolean {
  return SIGN_CHARACTER_PATTERN.test(character);
}

/** The keys of a command on one system that button, menu and key sheet name, the one shown on a button first. */
export function getKeysOn(command: CommandInput, platform: KeyPlatform): readonly string[] {
  return [...command.keys, ...(command.extraKeys?.[platform] ?? [])];
}

/** Every key that runs a command on one system: those of `getKeysOn` and the ones named nowhere (`unshownKeys`). */
export function getBoundKeysOn(command: CommandInput, platform: KeyPlatform): readonly string[] {
  return [...getKeysOn(command, platform), ...(command.unshownKeys ?? [])];
}

/** Whether a key of the command also applies while typing in a text field (`CommandInput.inInputs`). */
export function isKeyInInputs(command: CommandInput, key: string): boolean {
  const { inInputs = false } = command;
  return typeof inInputs === "boolean" ? inInputs : inInputs.includes(key);
}

/**
 * Whether commands of two scopes can apply at the same time: the scopes are the same, one of them is `app`, or one is a
 * part of the other (`rooms/timeline/diary` of `rooms/timeline`). Two rooms are never open at once, and neither are two
 * parts of a room.
 */
export function canScopesOverlap(scope: CommandScope, otherScope: CommandScope): boolean {
  return (
    scope === otherScope ||
    scope === "app" ||
    otherScope === "app" ||
    scope.startsWith(`${otherScope}/`) ||
    otherScope.startsWith(`${scope}/`)
  );
}

/**
 * Keys that two commands take at once. Two commands collide if their scopes can overlap (`canScopesOverlap`). Whether a
 * character and a position mean the same key on a particular layout is checked by the layout test.
 *
 * @param intendedKeySharings The pairs that share a key on purpose; they are left out.
 */
export function findConflicts(
  commands: readonly Command[],
  intendedKeySharings: readonly IntendedKeySharing[] = [],
): KeyConflict[] {
  const isIntended = (command: Command, otherCommand: Command) =>
    intendedKeySharings.some(
      (keySharing) => keySharing.commands.includes(command) && keySharing.commands.includes(otherCommand),
    );
  const seen = new Map<string, Command[]>();
  const conflicts: KeyConflict[] = [];
  for (const command of commands) {
    for (const key of new Set(getAllKeys(command).map(normalizeBinding))) {
      const others = seen.get(key) ?? [];
      for (const other of others) {
        if (canScopesOverlap(other.scope, command.scope) && !isIntended(other, command))
          conflicts.push({ key, ids: [other.id, command.id] });
      }
      seen.set(key, [...others, command]);
    }
  }
  return conflicts;
}

/** All keys of a command across all systems, also those named nowhere. */
function getAllKeys(command: CommandInput): string[] {
  return [
    ...command.keys,
    ...Object.values(command.extraKeys ?? {}).flat(),
    ...(command.unshownKeys ?? []),
    ...(command.keysInDialog ?? []),
  ];
}

/** Modifier keys in a fixed order so that `Shift+Mod+Z` and `Mod+Shift+Z` are recognised as equal. */
function normalizeBinding(binding: string): string {
  const parts = binding.split("+");
  const key = parts.pop() ?? "";
  return [...parts.toSorted(), key].join("+");
}
