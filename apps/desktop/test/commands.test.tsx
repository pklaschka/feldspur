// @vitest-environment happy-dom
/**
 * Das Befehlsregister (`apps/desktop/src/renderer/commands`): Regeln für Tasten bei der Anmeldung, Handlungen
 * anhängen und ausführen, Beschriftung je System und Sprache. Wie sich die Tasten auf verschiedenen
 * Tastaturlayouts verhalten, prüft `commands-layouts.test.ts`.
 */
import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import {
  attachHandler,
  bindKeys,
  defineCommands,
  findConflicts,
  keyLabel,
  keyProblem,
  runCommand,
} from "../src/renderer/commands/index.ts";
import { setLocale } from "../src/renderer/i18n/index.ts";

describe("Regeln für Tasten", () => {
  it.each`
    taste              | geht
    ${"Mod+Z"}         | ${true}
    ${"Mod+Shift+Z"}   | ${true}
    ${"Mod+[Digit1]"}  | ${true}
    ${"Mod+[Slash]"}   | ${true}
    ${"Mod+Enter"}     | ${true}
    ${"Shift+Enter"}   | ${true}
    ${"Escape"}        | ${true}
    ${"Space"}         | ${true}
    ${"[KeyJ]"}        | ${true}
    ${"Alt+ArrowLeft"} | ${true}
    ${"Mod+1"}         | ${false}
    ${"Mod+/"}         | ${false}
    ${"Mod++"}         | ${false}
    ${"Z"}             | ${false}
    ${"Shift+Z"}       | ${false}
    ${"Ctrl+Z"}        | ${false}
    ${"Mod+Mod+Z"}     | ${false}
    ${"Mod+z"}         | ${false}
    ${"Mod+Bogus"}     | ${false}
  `("$taste: erlaubt $geht", ({ taste, geht }) => {
    expect(keyProblem(taste) === null, keyProblem(taste) ?? "").toBe(geht);
  });

  it("lehnt bei der Anmeldung eine Ziffer als Zeichen ab und nennt die Lage als Ausweg", () => {
    expect(() => defineCommands("app", { a: { label: msg`A`, keys: ["Mod+1"] } })).toThrow("[Digit1]");
  });

  it("lehnt dieselbe Taste zweimal im selben Bereich ab, auch in anderer Reihenfolge der Zusatztasten", () => {
    const zweimal = () =>
      defineCommands("app", {
        a: { label: msg`A`, keys: ["Mod+Shift+K"] },
        b: { label: msg`B`, keys: ["Shift+Mod+K"] },
      });
    expect(zweimal).toThrow("app.a und app.b");
  });

  it("findet Überschneidungen zwischen einem Raum und der ganzen App, nicht zwischen zwei Räumen", () => {
    const app = defineCommands("app", { suchen: { label: msg`Suchen`, keys: ["Mod+K"] } });
    const a = defineCommands("rooms/a", { kleben: { label: msg`Kleben`, keys: ["Mod+K"] } });
    const b = defineCommands("rooms/b", { kappen: { label: msg`Kappen`, keys: ["Mod+K"] } });
    expect(findConflicts([...Object.values(a), ...Object.values(b)])).toEqual([]);
    expect(findConflicts([...Object.values(app), ...Object.values(a)])).toEqual([
      { key: "Mod+K", ids: ["app.suchen", "rooms/a.kleben"] },
    ]);
  });
});

describe("Handlungen", () => {
  const { sichern } = defineCommands("test", { sichern: { label: msg`Sichern`, keys: ["Mod+S"] } });

  it("gilt nur, solange eine Handlung angehängt ist", () => {
    let n = 0;
    expect(runCommand(sichern)).toBe(false);
    const detach = attachHandler(sichern, () => n++);
    expect(runCommand(sichern)).toBe(true);
    detach();
    expect(runCommand(sichern)).toBe(false);
    expect(n).toBe(1);
  });

  it("nimmt die zuletzt angehängte Handlung und fällt nach deren Abhängen auf die frühere zurück", () => {
    const calls: string[] = [];
    const raum = attachHandler(sichern, () => calls.push("Raum"));
    const blatt = attachHandler(sichern, () => calls.push("Blatt"));
    runCommand(sichern);
    blatt();
    runCommand(sichern);
    raum();
    expect(calls).toEqual(["Blatt", "Raum"]);
  });

  it("löst über die Taste aus und lässt sie dem Browser, solange nichts angehängt ist", () => {
    const unbind = bindKeys([sichern], "linux");
    const press = () => {
      const event = new KeyboardEvent("keydown", {
        key: "s",
        code: "KeyS",
        ctrlKey: true,
        cancelable: true,
        bubbles: true,
      });
      document.dispatchEvent(event);
      return event.defaultPrevented;
    };
    let n = 0;
    expect(press()).toBe(false);
    const detach = attachHandler(sichern, () => n++);
    expect(press()).toBe(true);
    detach();
    unbind();
    expect(n).toBe(1);
  });
});

describe("Beschriftung", () => {
  beforeEach(() => setLocale("de"));
  const azerty = new Map([["Digit1", "&"]]);

  it.each`
    taste             | system       | sprache | layout    | text
    ${"Mod+Z"}        | ${"windows"} | ${"de"} | ${null}   | ${"Strg+Z"}
    ${"Mod+Shift+Z"}  | ${"linux"}   | ${"de"} | ${null}   | ${"Strg+Umschalt+Z"}
    ${"Mod+Shift+Z"}  | ${"windows"} | ${"en"} | ${null}   | ${"Ctrl+Shift+Z"}
    ${"Mod+Shift+Z"}  | ${"mac"}     | ${"de"} | ${null}   | ${"⇧⌘Z"}
    ${"Mod+[Digit1]"} | ${"windows"} | ${"de"} | ${null}   | ${"Strg+1"}
    ${"Mod+[Digit1]"} | ${"windows"} | ${"de"} | ${azerty} | ${"Strg+&"}
    ${"Space"}        | ${"linux"}   | ${"de"} | ${null}   | ${"Leertaste"}
    ${"Mod+Enter"}    | ${"linux"}   | ${"de"} | ${null}   | ${"Strg+↵"}
  `("$taste auf $system in $sprache: $text", ({ taste, system, sprache, layout, text }) => {
    setLocale(sprache);
    expect(keyLabel(taste, system, layout, i18n)).toBe(text);
  });
});
