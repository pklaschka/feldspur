// @vitest-environment happy-dom
/**
 * Layout table for keyboard shortcuts: every registered command of the app is actually pressed on eight keyboard
 * layouts and three systems (as a keyboard event through the binding in `commands/binding.ts`). The test fails if a
 * command is unreachable on a layout or a key triggers two commands at once. Two rooms may take the same key, as both
 * are never open at once (`findConflicts`); so commands of another room that a key triggers too do not count.
 *
 * The layouts are given as the keyboard's four rows without Shift; nothing more is needed because the registration
 * (`commands/define.ts`) allows only letters as characters and requires everything else as a position. The rows match
 * the keyboards measured in the project files (`feldspur-design/redesign/stufe-0-proben/tasten`).
 */
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { attachHandler, bindKeys, getKeysOn, type Command, type KeyPlatform } from "../src/renderer/commands/index.ts";
import { ALL_COMMANDS, EDIT_COMMANDS, ROOM_COMMANDS } from "../src/renderer/shell/commands.ts";

/** Physical keys of the four rows, in the order of the characters in `LAYOUTS`. */
const CODES = [
  ..."1234567890".split("").map((digit) => `Digit${digit}`),
  ..."QWERTYUIOP".split("").map((letter) => `Key${letter}`),
  ..."ASDFGHJKL".split("").map((letter) => `Key${letter}`),
  "Semicolon",
  ..."ZXCVBNM".split("").map((letter) => `Key${letter}`),
  "Comma",
  "Period",
  "Slash",
];

const LAYOUTS: Record<string, string> = {
  German: "1234567890" + "qwertzuiop" + "asdfghjklö" + "yxcvbnm,.-",
  Swiss: "1234567890" + "qwertzuiop" + "asdfghjklö" + "yxcvbnm,.-",
  US: "1234567890" + "qwertyuiop" + "asdfghjkl;" + "zxcvbnm,./",
  UK: "1234567890" + "qwertyuiop" + "asdfghjkl;" + "zxcvbnm,./",
  "French (AZERTY)": "&é\"'(-è_çà" + "azertyuiop" + "qsdfghjklm" + "wxcvbn,;:!",
  "Nordic (Swedish)": "1234567890" + "qwertyuiop" + "asdfghjklö" + "zxcvbnm,.-",
  Dvorak: "1234567890" + "',.pyfgcrl" + "aoeuidhtns" + ";qjkxbmwvz",
  Russian: "1234567890" + "йцукенгшщз" + "фывапролдж" + "ячсмитьбю.",
};

const PLATFORMS: KeyPlatform[] = ["windows", "mac", "linux"];

interface KeyCombination {
  code: string;
  mod: boolean;
  shift: boolean;
  alt: boolean;
}

/** Presses a key the way the layout reports it and returns the ids of the triggered commands. */
function press(layout: string, platform: KeyPlatform, keyCombination: KeyCombination, fired: string[]): string[] {
  const char = LAYOUTS[layout]![CODES.indexOf(keyCombination.code)] ?? "";
  fired.length = 0;
  document.dispatchEvent(
    new KeyboardEvent("keydown", {
      key: keyCombination.shift ? char.toUpperCase() : char,
      code: keyCombination.code,
      ctrlKey: keyCombination.mod && platform !== "mac",
      metaKey: keyCombination.mod && platform === "mac",
      shiftKey: keyCombination.shift,
      altKey: keyCombination.alt,
      bubbles: true,
      cancelable: true,
    }),
  );
  return [...fired];
}

/** The key a shortcut is on in this layout: by position, by character, otherwise at the US place. */
function findKeyCombination(binding: string, layout: string): KeyCombination | null {
  const parts = binding.split("+");
  const key = parts.pop()!;
  const mods = { mod: parts.includes("Mod"), shift: parts.includes("Shift"), alt: parts.includes("Alt") };
  const physical = /^\[(.+)\]$/.exec(key)?.[1];
  if (physical) return { code: physical, ...mods };
  if (!/^[A-Z]$/.test(key)) return null; // named keys (Enter, Escape …) are in the same place everywhere
  const at = LAYOUTS[layout]!.indexOf(key.toLowerCase());
  const latin = /[a-z]/.test(LAYOUTS[layout]!);
  return { code: at >= 0 ? CODES[at]! : latin ? "" : CODES[LAYOUTS.US!.indexOf(key.toLowerCase())]!, ...mods };
}

const SCOPE_BY_COMMAND_ID = new Map(ALL_COMMANDS.map((command) => [command.id, command.scope]));

/** Whether two commands can apply at once: they are in the same scope, or one of them applies everywhere. */
function canApplyTogether(commandId: string, otherCommandId: string): boolean {
  const scope = SCOPE_BY_COMMAND_ID.get(commandId);
  const otherScope = SCOPE_BY_COMMAND_ID.get(otherCommandId);
  return scope === otherScope || scope === "app" || otherScope === "app";
}

describe.each(PLATFORMS)("keyboard shortcuts on %s", (platform) => {
  const fired: string[] = [];
  const undo: (() => void)[] = [];

  beforeAll(() => {
    undo.push(bindKeys(ALL_COMMANDS, platform));
    for (const command of ALL_COMMANDS) undo.push(attachHandler(command, () => fired.push(command.id)));
  });
  afterAll(() => undo.forEach((stop) => stop()));

  const cases = Object.keys(LAYOUTS).flatMap((layout) =>
    ALL_COMMANDS.flatMap((command: Command) => getKeysOn(command, platform).map((key) => ({ layout, command, key }))),
  );

  it.each(cases)("$layout: $key triggers $command.id", ({ layout, command, key }) => {
    const target = findKeyCombination(key, layout);
    if (!target) return;
    expect(target.code, `${key} is not reachable on ${layout}`).not.toBe("");
    const firedTogether = press(layout, platform, target, fired).filter((id) => canApplyTogether(id, command.id));
    expect(firedTogether).toEqual([command.id]);
  });

  it.each(Object.keys(LAYOUTS))("%s: no key triggers two commands", (layout) => {
    const combos = [
      { mod: true, shift: false, alt: false },
      { mod: true, shift: true, alt: false },
      { mod: false, shift: false, alt: true },
      { mod: true, shift: false, alt: true },
    ];
    const double = CODES.flatMap((code) =>
      combos.map((combo) => ({ code, ...combo, ids: press(layout, platform, { code, ...combo }, fired) })),
    ).filter((result) =>
      result.ids.some((id, index) => result.ids.slice(index + 1).some((other) => canApplyTogether(id, other))),
    );
    expect(double).toEqual([]);
  });
});

describe("undo and redo are on the letter Z", () => {
  const fired: string[] = [];
  const undo: (() => void)[] = [];
  beforeAll(() => {
    undo.push(bindKeys(ALL_COMMANDS, "windows"));
    for (const command of ALL_COMMANDS) undo.push(attachHandler(command, () => fired.push(command.id)));
  });
  afterAll(() => undo.forEach((stop) => stop()));

  it.each`
    layout       | key       | shift    | command
    ${"US"}      | ${"KeyZ"} | ${false} | ${EDIT_COMMANDS.undo.id}
    ${"US"}      | ${"KeyZ"} | ${true}  | ${EDIT_COMMANDS.redo.id}
    ${"German"}  | ${"KeyY"} | ${false} | ${EDIT_COMMANDS.undo.id}
    ${"German"}  | ${"KeyY"} | ${true}  | ${EDIT_COMMANDS.redo.id}
    ${"Russian"} | ${"KeyZ"} | ${false} | ${EDIT_COMMANDS.undo.id}
  `("$layout, key $key (shift: $shift): $command", ({ layout, key, shift, command }) => {
    expect(press(layout, "windows", { code: key, mod: true, shift, alt: false }, fired)).toEqual([command]);
  });

  it("opens the first room on AZERTY with the digit key, even though “&” is there without Shift", () => {
    const first = Object.values(ROOM_COMMANDS)[0]!;
    expect(press("French (AZERTY)", "windows", { code: "Digit1", mod: true, shift: false, alt: false }, fired)).toEqual(
      [first.id],
    );
  });
});
