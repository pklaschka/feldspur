// @vitest-environment happy-dom
/**
 * Layout-Tabelle für Tastenkürzel: Jeder angemeldete Befehl der App wird auf acht Tastaturlayouts und drei
 * Systemen wirklich gedrückt (als Tastaturereignis durch die Bindung in `commands/binding.ts`). Der Test schlägt
 * fehl, wenn ein Befehl auf einem Layout nicht erreichbar ist oder eine Taste zwei Befehle zugleich auslöst.
 *
 * Die Layouts stehen als die vier Reihen der Tastatur ohne Umschalt; mehr braucht es nicht, weil die Anmeldung
 * (`commands/define.ts`) als Zeichen nur Buchstaben zulässt und alles andere als Lage verlangt. Die Zeilen
 * entsprechen den Messungen aus Stufe 0 (Projektdateien, `feldspur-design/redesign/stufe-0-proben/tasten`).
 */
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { attachHandler, bindKeys, keysOn, type Command, type KeyPlatform } from "../src/renderer/commands/index.ts";
import { ALL_COMMANDS, EDIT_COMMANDS, ROOM_COMMANDS } from "../src/renderer/shell/commands.ts";

/** Physische Tasten der vier Reihen, in der Reihenfolge der Zeichen in `LAYOUTS`. */
const CODES = [
  ..."1234567890".split("").map((d) => `Digit${d}`),
  ..."QWERTYUIOP".split("").map((k) => `Key${k}`),
  ..."ASDFGHJKL".split("").map((k) => `Key${k}`),
  "Semicolon",
  ..."ZXCVBNM".split("").map((k) => `Key${k}`),
  "Comma",
  "Period",
  "Slash",
];

const LAYOUTS: Record<string, string> = {
  Deutsch: "1234567890" + "qwertzuiop" + "asdfghjklö" + "yxcvbnm,.-",
  Schweiz: "1234567890" + "qwertzuiop" + "asdfghjklö" + "yxcvbnm,.-",
  US: "1234567890" + "qwertyuiop" + "asdfghjkl;" + "zxcvbnm,./",
  UK: "1234567890" + "qwertyuiop" + "asdfghjkl;" + "zxcvbnm,./",
  "Französisch (AZERTY)": "&é\"'(-è_çà" + "azertyuiop" + "qsdfghjklm" + "wxcvbn,;:!",
  "Nordisch (Schwedisch)": "1234567890" + "qwertyuiop" + "asdfghjklö" + "zxcvbnm,.-",
  Dvorak: "1234567890" + "',.pyfgcrl" + "aoeuidhtns" + ";qjkxbmwvz",
  Russisch: "1234567890" + "йцукенгшщз" + "фывапролдж" + "ячсмитьбю.",
};

const PLATFORMS: KeyPlatform[] = ["windows", "mac", "linux"];

interface Press {
  code: string;
  mod: boolean;
  shift: boolean;
  alt: boolean;
}

/** Drückt eine Taste so, wie das Layout sie meldet, und gibt die Kennungen der ausgelösten Befehle zurück. */
function press(layout: string, platform: KeyPlatform, p: Press, fired: string[]): string[] {
  const char = LAYOUTS[layout]![CODES.indexOf(p.code)] ?? "";
  fired.length = 0;
  document.dispatchEvent(
    new KeyboardEvent("keydown", {
      key: p.shift ? char.toUpperCase() : char,
      code: p.code,
      ctrlKey: p.mod && platform !== "mac",
      metaKey: p.mod && platform === "mac",
      shiftKey: p.shift,
      altKey: p.alt,
      bubbles: true,
      cancelable: true,
    }),
  );
  return [...fired];
}

/** Die Taste, auf der ein Kürzel auf diesem Layout liegt: nach Lage, nach Zeichen, sonst an der US-Stelle. */
function where(binding: string, layout: string): Press | null {
  const parts = binding.split("+");
  const key = parts.pop()!;
  const mods = { mod: parts.includes("Mod"), shift: parts.includes("Shift"), alt: parts.includes("Alt") };
  const physical = /^\[(.+)\]$/.exec(key)?.[1];
  if (physical) return { code: physical, ...mods };
  if (!/^[A-Z]$/.test(key)) return null; // benannte Tasten (Enter, Escape …) liegen überall gleich
  const at = LAYOUTS[layout]!.indexOf(key.toLowerCase());
  const latin = /[a-z]/.test(LAYOUTS[layout]!);
  return { code: at >= 0 ? CODES[at]! : latin ? "" : CODES[LAYOUTS.US!.indexOf(key.toLowerCase())]!, ...mods };
}

describe.each(PLATFORMS)("Tastenkürzel unter %s", (platform) => {
  const fired: string[] = [];
  const undo: (() => void)[] = [];

  beforeAll(() => {
    undo.push(bindKeys(ALL_COMMANDS, platform));
    for (const command of ALL_COMMANDS) undo.push(attachHandler(command, () => fired.push(command.id)));
  });
  afterAll(() => undo.forEach((stop) => stop()));

  const cases = Object.keys(LAYOUTS).flatMap((layout) =>
    ALL_COMMANDS.flatMap((command: Command) => keysOn(command, platform).map((key) => ({ layout, command, key }))),
  );

  it.each(cases)("$layout: $key löst $command.id aus", ({ layout, command, key }) => {
    const target = where(key, layout);
    if (!target) return;
    expect(target.code, `${key} ist auf ${layout} nicht erreichbar`).not.toBe("");
    expect(press(layout, platform, target, fired)).toEqual([command.id]);
  });

  it.each(Object.keys(LAYOUTS))("%s: keine Taste löst zwei Befehle aus", (layout) => {
    const combos = [
      { mod: true, shift: false, alt: false },
      { mod: true, shift: true, alt: false },
      { mod: false, shift: false, alt: true },
      { mod: true, shift: false, alt: true },
    ];
    const double = CODES.flatMap((code) =>
      combos.map((combo) => ({ code, ...combo, ids: press(layout, platform, { code, ...combo }, fired) })),
    ).filter((result) => result.ids.length > 1);
    expect(double).toEqual([]);
  });
});

describe("Rückgängig und Wiederholen liegen auf dem Buchstaben Z", () => {
  const fired: string[] = [];
  const undo: (() => void)[] = [];
  beforeAll(() => {
    undo.push(bindKeys(ALL_COMMANDS, "windows"));
    for (const command of ALL_COMMANDS) undo.push(attachHandler(command, () => fired.push(command.id)));
  });
  afterAll(() => undo.forEach((stop) => stop()));

  it.each`
    layout        | taste     | umschalt | befehl
    ${"US"}       | ${"KeyZ"} | ${false} | ${EDIT_COMMANDS.undo.id}
    ${"US"}       | ${"KeyZ"} | ${true}  | ${EDIT_COMMANDS.redo.id}
    ${"Deutsch"}  | ${"KeyY"} | ${false} | ${EDIT_COMMANDS.undo.id}
    ${"Deutsch"}  | ${"KeyY"} | ${true}  | ${EDIT_COMMANDS.redo.id}
    ${"Russisch"} | ${"KeyZ"} | ${false} | ${EDIT_COMMANDS.undo.id}
  `("$layout, Taste $taste (Umschalt: $umschalt): $befehl", ({ layout, taste, umschalt, befehl }) => {
    expect(press(layout, "windows", { code: taste, mod: true, shift: umschalt, alt: false }, fired)).toEqual([befehl]);
  });

  it("öffnet auf AZERTY den ersten Raum mit der Zifferntaste, obwohl dort ohne Umschalt „&“ steht", () => {
    const first = Object.values(ROOM_COMMANDS)[0]!;
    expect(
      press("Französisch (AZERTY)", "windows", { code: "Digit1", mod: true, shift: false, alt: false }, fired),
    ).toEqual([first.id]);
  });
});
