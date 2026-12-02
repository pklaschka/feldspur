/**
 * Anmeldung von Befehlen: Name, Taste und der Bereich, in dem sie gelten. Die Anmeldung ist eine feste Liste je
 * Modul und braucht kein React, damit das Blatt „Alle Tasten“, das Spickblatt und der Layout-Test
 * (`apps/desktop/test/commands-layouts.test.ts`) sie lesen können. Was ein Befehl tut, hängt die Komponente an,
 * die gerade offen ist (`useCommand.ts`).
 *
 * Jede Taste sagt, wie sie gemeint ist: als Zeichen (`Mod+Z`, der Buchstabe, wo immer er liegt) oder als Lage
 * (`Mod+[Digit1]`, die Taste an dieser Stelle der Tastatur, benannt nach `KeyboardEvent.code`). `Mod` ist Strg,
 * auf dem Mac die Befehlstaste.
 */
import { bug } from "@feldspur/core/errors";
import type { MessageDescriptor } from "@lingui/core";

/** Betriebssystem, nach dem sich Tasten unterscheiden können. */
export type KeyPlatform = "mac" | "windows" | "linux";

/** Wo ein Befehl gilt: `app` überall, sonst der Name des Moduls, das ihn anmeldet (etwa `rooms/timeline`). */
export type CommandScope = "app" | (string & {});

/** Was ein Modul zu einem Befehl angibt, wenn es ihn anmeldet. */
export interface CommandInput {
  /** Name für Knopf, Tooltip und das Blatt „Alle Tasten“; übersetzt wird beim Anzeigen. */
  label: MessageDescriptor;
  /** Tasten, die erste wird angezeigt. Leer: Befehl ohne Taste. */
  keys: readonly string[];
  /** Weitere Tasten, die nur auf einem System üblich sind (etwa Strg Y für „Wiederholen“ unter Windows). */
  extraKeys?: Partial<Record<KeyPlatform, readonly string[]>>;
  /** Gilt auch, während in einem Textfeld geschrieben wird. Ohne Angabe geht die Texteingabe vor. */
  inInputs?: boolean;
}

/** Ein angemeldeter Befehl mit Kennung und Geltungsbereich. */
export interface Command extends CommandInput {
  /** Eindeutig in der ganzen App: `<Bereich>.<Name>`. */
  id: string;
  scope: CommandScope;
}

const MODIFIERS = new Set(["Mod", "Shift", "Alt"]);
/** Benannte Tasten, die auf jedem Layout an derselben Stelle direkt erreichbar sind. */
const NAMED_KEYS =
  /^(Enter|Escape|Space|Tab|Backspace|Delete|Home|End|PageUp|PageDown|Arrow(Up|Down|Left|Right)|F([1-9]|1[0-2]))$/;
const PHYSICAL_KEY = /^\[(Key[A-Z]|Digit[0-9]|Comma|Period|Semicolon|Quote|Slash|Minus|Equal|Backquote)\]$/;

/**
 * Prüft eine Taste gegen die Regeln für Tastaturlayouts und gibt den Grund zurück, wenn sie nicht geht. Als
 * Zeichen sind nur Buchstaben und benannte Tasten erlaubt: Ziffern und Satzzeichen liegen je nach Layout hinter
 * Umschalt oder AltGr (auf AZERTY etwa alle Ziffern) und müssen deshalb als Lage angegeben werden.
 */
export function keyProblem(binding: string): string | null {
  const parts = binding.split("+");
  const key = parts.pop() ?? "";
  const unknown = parts.find((p) => !MODIFIERS.has(p));
  if (unknown) return `„${unknown}“ ist keine erlaubte Zusatztaste (Mod, Shift, Alt)`;
  if (new Set(parts).size !== parts.length) return "eine Zusatztaste steht doppelt";
  if (/^[A-Z]$/.test(key) || NAMED_KEYS.test(key) || PHYSICAL_KEY.test(key)) {
    const bare = parts.every((p) => p === "Shift");
    if (bare && /^[A-Z]$/.test(key)) return "ein Buchstabe ohne Mod oder Alt würde beim Schreiben auslösen";
    return null;
  }
  if (/^[0-9]$/.test(key)) return `die Ziffer als Lage angeben: [Digit${key}]`;
  return `„${key}“ ist kein Buchstabe und keine benannte Taste; Satzzeichen als Lage angeben, etwa [Slash]`;
}

/**
 * Meldet die Befehle eines Bereichs an. Wirft beim Laden des Moduls, wenn eine Taste gegen die Regeln verstößt
 * oder im selben Bereich doppelt vergeben ist; Überschneidungen zwischen Bereichen prüft `findConflicts`.
 */
export function defineCommands<const T extends Record<string, CommandInput>>(
  scope: CommandScope,
  inputs: T,
): { readonly [K in keyof T & string]: Command } {
  const out: Record<string, Command> = {};
  for (const [name, input] of Object.entries(inputs)) {
    const id = `${scope}.${name}`;
    for (const key of allKeys(input)) {
      const problem = keyProblem(key);
      if (problem) throw bug("renderer/commands", `Befehl ${id}, Taste ${key}: ${problem}`);
    }
    out[name] = { ...input, id, scope };
  }
  const clash = findConflicts(Object.values(out))[0];
  if (clash) throw bug("renderer/commands", `Taste ${clash.key} ist doppelt vergeben: ${clash.ids.join(" und ")}`);
  return out as { readonly [K in keyof T & string]: Command };
}

/** Alle Tasten eines Befehls über alle Systeme. */
function allKeys(command: CommandInput): string[] {
  return [...command.keys, ...Object.values(command.extraKeys ?? {}).flat()];
}

/** Die Tasten eines Befehls auf einem System, die angezeigte zuerst. */
export function keysOn(command: CommandInput, platform: KeyPlatform): readonly string[] {
  return [...command.keys, ...(command.extraKeys?.[platform] ?? [])];
}

/** Zusatztasten in fester Reihenfolge, damit `Shift+Mod+Z` und `Mod+Shift+Z` als gleich erkannt werden. */
function normalized(binding: string): string {
  const parts = binding.split("+");
  const key = parts.pop() ?? "";
  return [...parts.toSorted(), key].join("+");
}

/** Zwei Befehle (`ids`), die im selben Bereich dieselbe Taste (`key`) belegen. */
export interface KeyConflict {
  key: string;
  ids: [string, string];
}

/**
 * Tasten, die zwei Befehle zugleich belegen. Zwei Befehle stoßen zusammen, wenn sie im selben Bereich liegen oder
 * einer von beiden überall gilt; zwei Räume dürfen dieselbe Taste verschieden belegen, weil nie beide offen sind.
 * Ob ein Zeichen und eine Lage auf einem bestimmten Layout dieselbe Taste meinen, prüft der Layout-Test.
 */
export function findConflicts(commands: readonly Command[]): KeyConflict[] {
  const seen = new Map<string, Command[]>();
  const conflicts: KeyConflict[] = [];
  for (const command of commands) {
    for (const key of new Set(allKeys(command).map(normalized))) {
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
