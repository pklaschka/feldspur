// @vitest-environment happy-dom
/**
 * Layout table for keyboard shortcuts: every registered command of the app is actually pressed on eight keyboard
 * layouts and three systems (as a keyboard event through the binding in `commands/binding.ts`). The test fails if a
 * command is unreachable on a layout or a key triggers two commands at once. Two rooms may take the same key, as both
 * are never open at once (`findConflicts`); so each key is pressed with the commands of one room attached, as in the
 * app.
 *
 * The layouts are given as what each key types without Shift, and for the signs + − = ? also where they are typed with
 * Shift; nothing more is needed because the registration (`commands/define.ts`) allows only letters and these signs as
 * characters and requires everything else as a position. The rows match the keyboards measured in the project files
 * (`feldspur-design/redesign/stufe-0-proben/tasten`).
 */
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import {
  attachHandler,
  bindKeys,
  canScopesOverlap,
  findConflicts,
  getBoundKeysOn,
  type Command,
  type KeyPlatform,
} from "../src/renderer/commands/index.ts";
import { PREVIEW_COMMANDS } from "../src/renderer/rooms/preview/index.ts";
import { TIMELINE_COMMANDS } from "../src/renderer/rooms/timeline/index.ts";
import { ALL_COMMANDS, EDIT_COMMANDS, INTENDED_KEY_SHARINGS, ROOM_COMMANDS } from "../src/renderer/shell/commands.ts";

interface KeyCombination {
  code: string;
  mod: boolean;
  shift: boolean;
  alt: boolean;
}

/** The physical keys that type a character, in the order of the characters in `LAYOUTS`. */
const CODES = [
  ..."1234567890".split("").map((digit) => `Digit${digit}`),
  ..."QWERTYUIOP".split("").map((letter) => `Key${letter}`),
  ..."ASDFGHJKL".split("").map((letter) => `Key${letter}`),
  "Semicolon",
  ..."ZXCVBNM".split("").map((letter) => `Key${letter}`),
  "Comma",
  "Period",
  "Slash",
  "Minus",
  "Equal",
  "BracketLeft",
  "BracketRight",
  "Quote",
];

/** Represents a dead key in `LAYOUTS`, which only adds an accent to the next letter; the browser calls it `Dead`. */
const DEAD_KEY = "◌";

const LAYOUTS: Record<string, string> = {
  German: "1234567890" + "qwertzuiop" + "asdfghjklö" + "yxcvbnm,.-" + "ß◌ü+ä",
  Swiss: "1234567890" + "qwertzuiop" + "asdfghjklö" + "yxcvbnm,.-" + "'◌ü◌ä",
  US: "1234567890" + "qwertyuiop" + "asdfghjkl;" + "zxcvbnm,./" + "-=[]'",
  UK: "1234567890" + "qwertyuiop" + "asdfghjkl;" + "zxcvbnm,./" + "-=[]'",
  "French (AZERTY)": "&é\"'(-è_çà" + "azertyuiop" + "qsdfghjklm" + "wxcvbn,;:!" + ")=◌$ù",
  "Nordic (Swedish)": "1234567890" + "qwertyuiop" + "asdfghjklö" + "zxcvbnm,.-" + "+◌å◌ä",
  Dvorak: "1234567890" + "',.pyfgcrl" + "aoeuidhtns" + ";qjkxbmwvz" + "[]/=-",
  Russian: "1234567890" + "йцукенгшщз" + "фывапролдж" + "ячсмитьбю." + "-=хъэ",
};

/** Where a layout types one of the signs + − = ? with Shift, by the code of the key. */
const SIGNS_WITH_SHIFT: Record<string, Record<string, string>> = {
  German: { Digit0: "=", Minus: "?" },
  Swiss: { Digit1: "+", Digit0: "=", Minus: "?" },
  US: { Equal: "+", Slash: "?" },
  UK: { Equal: "+", Slash: "?" },
  "French (AZERTY)": { Equal: "+", KeyM: "?" },
  "Nordic (Swedish)": { Digit0: "=", Minus: "?" },
  Dvorak: { BracketRight: "+", BracketLeft: "?" },
  Russian: { Equal: "+", Digit7: "?" },
};

/** Stands for what Shift and a digit key type where it is none of the signs above (`&`, `§`): no command takes it. */
const CHARACTER_WITHOUT_COMMAND = "&";

/** The layouts that type the digits with Shift only. */
const LAYOUTS_WITH_DIGITS_ON_SHIFT = ["French (AZERTY)"];

const PLATFORMS: KeyPlatform[] = ["windows", "mac", "linux"];

const SCOPE_BY_COMMAND_ID = new Map(ALL_COMMANDS.map((command) => [command.id, command.scope]));
/** The rooms by the scope of their commands (`rooms/timeline`), without the parts of them. */
const ROOM_SCOPES = [...new Set(ALL_COMMANDS.map((command) => getRoomScope(command)))].filter(
  (scope) => scope !== "app",
);

describe.each(PLATFORMS)("keyboard shortcuts on %s", (platform) => {
  let unbindKeys = () => {};
  beforeAll(() => {
    unbindKeys = bindKeys(ALL_COMMANDS, platform);
  });
  afterAll(() => unbindKeys());

  const cases = Object.keys(LAYOUTS).flatMap((layout) =>
    ALL_COMMANDS.flatMap((command: Command) =>
      getBoundKeysOn(command, platform).map((key) => ({ layout, command, key })),
    ),
  );

  it.each(cases)("$layout: $key triggers $command.id", ({ layout, command, key }) => {
    const target = findKeyCombination(key, layout);
    if (!target) return;
    // The digits of the preview follow the character where it counts; “the digit keys of the preview” tests them.
    if (/^(Shift\+)?\[Digit/.test(key)) return;
    expect(target.code, `${key} is not reachable on ${layout}`).not.toBe("");
    const firedTogether = press(layout, platform, target, getRoomScope(command)).filter((id) =>
      canApplyTogether(id, command.id),
    );
    expect(firedTogether).toEqual([command.id]);
  });

  it.each(Object.keys(LAYOUTS))("%s: no key triggers two commands", (layout) => {
    const combos = [
      { mod: false, shift: false, alt: false },
      { mod: false, shift: true, alt: false },
      { mod: true, shift: false, alt: false },
      { mod: true, shift: true, alt: false },
      { mod: false, shift: false, alt: true },
      { mod: true, shift: false, alt: true },
    ];
    const double = ROOM_SCOPES.flatMap((roomScope) =>
      CODES.flatMap((code) =>
        combos.map((combo) => ({ code, ...combo, ids: press(layout, platform, { code, ...combo }, roomScope) })),
      ),
    ).filter((result) =>
      result.ids.some((id, index) => result.ids.slice(index + 1).some((other) => canApplyTogether(id, other))),
    );
    expect(double).toEqual([]);
  });
});

describe("undo and redo are on the letter Z", () => {
  let unbindKeys = () => {};
  beforeAll(() => {
    unbindKeys = bindKeys(ALL_COMMANDS, "windows");
  });
  afterAll(() => unbindKeys());

  it.each`
    layout       | key       | shift    | command
    ${"US"}      | ${"KeyZ"} | ${false} | ${EDIT_COMMANDS.undo.id}
    ${"US"}      | ${"KeyZ"} | ${true}  | ${EDIT_COMMANDS.redo.id}
    ${"German"}  | ${"KeyY"} | ${false} | ${EDIT_COMMANDS.undo.id}
    ${"German"}  | ${"KeyY"} | ${true}  | ${EDIT_COMMANDS.redo.id}
    ${"Russian"} | ${"KeyZ"} | ${false} | ${EDIT_COMMANDS.undo.id}
  `("$layout, key $key (shift: $shift): $command", ({ layout, key, shift, command }) => {
    expect(press(layout, "windows", { code: key, mod: true, shift, alt: false }, "app")).toEqual([command]);
  });

  it("opens the first room on AZERTY with the digit key, even though “&” is there without Shift", () => {
    const first = Object.values(ROOM_COMMANDS)[0]!;
    expect(press("French (AZERTY)", "windows", { code: "Digit1", mod: true, shift: false, alt: false }, "app")).toEqual(
      [first.id],
    );
  });
});

describe("the digit keys of the preview", () => {
  let unbindKeys = () => {};
  beforeAll(() => {
    unbindKeys = bindKeys(ALL_COMMANDS, "windows");
  });
  afterAll(() => unbindKeys());

  const digitCases = Object.keys(LAYOUTS).flatMap((layout) =>
    "123456789"
      .split("")
      .map((digit) => ({ layout, digit, isTypedWithShift: LAYOUTS_WITH_DIGITS_ON_SHIFT.includes(layout) })),
  );

  it.each(digitCases)("$layout: typing $digit lets only that track be heard", ({ layout, digit, isTypedWithShift }) => {
    expect(
      press(
        layout,
        "windows",
        { code: `Digit${digit}`, mod: false, shift: isTypedWithShift, alt: false },
        "rooms/preview",
      ),
    ).toEqual([`rooms/preview.soloTrack${digit}`]);
  });

  it.each`
    layout               | code        | shift    | command                        | reason
    ${"French (AZERTY)"} | ${"Digit6"} | ${false} | ${PREVIEW_COMMANDS.zoomOut}    | ${"the key types “-”"}
    ${"French (AZERTY)"} | ${"Digit6"} | ${true}  | ${PREVIEW_COMMANDS.soloTrack6} | ${"the key types “6”"}
    ${"French (AZERTY)"} | ${"Digit5"} | ${false} | ${PREVIEW_COMMANDS.soloTrack5} | ${"no command takes “(”"}
    ${"German"}          | ${"Digit6"} | ${false} | ${PREVIEW_COMMANDS.soloTrack6} | ${"the key types “6”"}
    ${"German"}          | ${"Digit6"} | ${true}  | ${null}                        | ${"Shift types another character"}
  `("$layout, $code (shift: $shift): $reason", ({ layout, code, shift, command }) => {
    expect(press(layout, "windows", { code, mod: false, shift, alt: false }, "rooms/preview")).toEqual(
      command === null ? [] : [command.id],
    );
  });
});

describe("the signs + and − of the number pad", () => {
  it.each`
    code                | key    | command
    ${"NumpadAdd"}      | ${"+"} | ${TIMELINE_COMMANDS.zoomIn}
    ${"NumpadSubtract"} | ${"-"} | ${TIMELINE_COMMANDS.zoomOut}
    ${"NumpadAdd"}      | ${"+"} | ${PREVIEW_COMMANDS.zoomIn}
    ${"NumpadSubtract"} | ${"-"} | ${PREVIEW_COMMANDS.zoomOut}
  `("$code triggers $command.id", ({ code, key, command }) => {
    // Given
    const fired: string[] = [];
    const undo = [bindKeys([command], "windows"), attachHandler(command, () => fired.push(command.id))];
    // When
    document.dispatchEvent(new KeyboardEvent("keydown", { key, code, bubbles: true, cancelable: true }));
    // Then
    expect(fired).toEqual([command.id]);
    undo.forEach((stop) => stop());
  });
});

describe("keys two commands share", () => {
  it("are all named with a reason, in a room and the parts of it too", () => {
    expect(findConflicts(ALL_COMMANDS, INTENDED_KEY_SHARINGS)).toEqual([]);
  });

  it.each(INTENDED_KEY_SHARINGS)("$commands.0.id and $commands.1.id do share one", ({ commands }) => {
    expect(findConflicts(commands)).not.toEqual([]);
  });
});

/**
 * Presses a key the way the layout reports it, with the commands attached that apply everywhere and those of one room
 * with its parts, and returns the ids of the triggered commands.
 */
function press(layout: string, platform: KeyPlatform, keyCombination: KeyCombination, roomScope: string): string[] {
  const plainKey = LAYOUTS[layout]![CODES.indexOf(keyCombination.code)] ?? "";
  const shiftedKey =
    SIGNS_WITH_SHIFT[layout]![keyCombination.code] ?? getShiftedCharacter(layout, keyCombination.code, plainKey);
  const key = keyCombination.shift ? shiftedKey : plainKey;
  const fired: string[] = [];
  const detachHandlers = ALL_COMMANDS.filter((command) => ["app", roomScope].includes(getRoomScope(command))).map(
    (command) => attachHandler(command, () => fired.push(command.id)),
  );
  document.dispatchEvent(
    new KeyboardEvent("keydown", {
      key: key === DEAD_KEY ? "Dead" : key,
      code: keyCombination.code,
      ctrlKey: keyCombination.mod && platform !== "mac",
      metaKey: keyCombination.mod && platform === "mac",
      shiftKey: keyCombination.shift,
      altKey: keyCombination.alt,
      bubbles: true,
      cancelable: true,
    }),
  );
  detachHandlers.forEach((detach) => detach());
  return fired;
}

/** What Shift and a key type in this layout, but for the signs in `SIGNS_WITH_SHIFT`. */
function getShiftedCharacter(layout: string, code: string, plainKey: string): string {
  if (!code.startsWith("Digit")) return plainKey.toUpperCase();
  return LAYOUTS_WITH_DIGITS_ON_SHIFT.includes(layout) ? code.slice("Digit".length) : CHARACTER_WITHOUT_COMMAND;
}

/** The key a shortcut is on in this layout: by position, by character, otherwise at the US place. */
function findKeyCombination(binding: string, layout: string): KeyCombination | null {
  if (/^[+=?-]$/.test(binding)) return findSignKey(binding, layout);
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

/** The key that types one of the signs + − = ? in this layout, with Shift or without. */
function findSignKey(sign: string, layout: string): KeyCombination {
  const at = LAYOUTS[layout]!.indexOf(sign);
  if (at >= 0) return { code: CODES[at]!, mod: false, shift: false, alt: false };
  const codeWithShift = Object.entries(SIGNS_WITH_SHIFT[layout]!).find(([, typedSign]) => typedSign === sign)?.[0];
  return { code: codeWithShift ?? "", mod: false, shift: true, alt: false };
}

/** Whether two commands can apply at once: their scopes overlap, and the pair is not a named exception. */
function canApplyTogether(commandId: string, otherCommandId: string): boolean {
  const isIntended = INTENDED_KEY_SHARINGS.some(({ commands }) =>
    [commandId, otherCommandId].every((id) => commands.some((command) => command.id === id)),
  );
  return (
    commandId === otherCommandId ||
    (!isIntended && canScopesOverlap(SCOPE_BY_COMMAND_ID.get(commandId)!, SCOPE_BY_COMMAND_ID.get(otherCommandId)!))
  );
}

/** The scope of the room a command belongs to, also for one of its parts; `app` for what applies everywhere. */
function getRoomScope({ scope }: Command): string {
  return scope.split("/").slice(0, 2).join("/");
}
