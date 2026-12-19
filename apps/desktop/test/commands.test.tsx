// @vitest-environment happy-dom
/**
 * The command registry (`apps/desktop/src/renderer/commands`): rules for keys at registration, attaching and running
 * handlers, labels per system and language. How the keys behave on different keyboard layouts is checked by
 * `commands-layouts.test.ts`.
 */
import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import {
  attachHandler,
  bindKeys,
  defineCommands,
  findConflicts,
  formatKeyLabel,
  findKeyProblem,
  runCommand,
} from "../src/renderer/commands/index.ts";
import { setLocale } from "../src/renderer/i18n/index.ts";

describe("rules for keys", () => {
  it.each`
    key                | works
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
  `("$key: allowed $works", ({ key, works }) => {
    expect(findKeyProblem(key) === null, findKeyProblem(key) ?? "").toBe(works);
  });

  it("rejects a digit as a character at registration and names the position as the way out", () => {
    expect(() => defineCommands("app", { a: { label: msg`A`, keys: ["Mod+1"] } })).toThrow("[Digit1]");
  });

  it("rejects the same key twice in the same scope, even with modifiers in a different order", () => {
    const defineTwice = () =>
      defineCommands("app", {
        a: { label: msg`A`, keys: ["Mod+Shift+K"] },
        b: { label: msg`B`, keys: ["Shift+Mod+K"] },
      });
    expect(defineTwice).toThrow("app.a and app.b");
  });

  it("finds overlaps between a room and the whole app, not between two rooms", () => {
    const app = defineCommands("app", { search: { label: msg`Suchen`, keys: ["Mod+K"] } });
    const commandsA = defineCommands("rooms/a", { paste: { label: msg`Kleben`, keys: ["Mod+K"] } });
    const commandsB = defineCommands("rooms/b", { cut: { label: msg`Kappen`, keys: ["Mod+K"] } });
    expect(findConflicts([...Object.values(commandsA), ...Object.values(commandsB)])).toEqual([]);
    expect(findConflicts([...Object.values(app), ...Object.values(commandsA)])).toEqual([
      { key: "Mod+K", ids: ["app.search", "rooms/a.paste"] },
    ]);
  });
});

describe("Actions", () => {
  const { save } = defineCommands("test", { save: { label: msg`Sichern`, keys: ["Mod+S"] } });

  it("applies only while a handler is attached", () => {
    let callCount = 0;
    expect(runCommand(save)).toBe(false);
    const detach = attachHandler(save, () => callCount++);
    expect(runCommand(save)).toBe(true);
    detach();
    expect(runCommand(save)).toBe(false);
    expect(callCount).toBe(1);
  });

  it("takes the most recently attached handler and falls back to the earlier one after it detaches", () => {
    const calls: string[] = [];
    const room = attachHandler(save, () => calls.push("Raum"));
    const sheet = attachHandler(save, () => calls.push("Blatt"));
    runCommand(save);
    sheet();
    runCommand(save);
    room();
    expect(calls).toEqual(["Blatt", "Raum"]);
  });

  it("triggers via the key and leaves it to the browser while nothing is attached", () => {
    const unbind = bindKeys([save], "linux");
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
    let callCount = 0;
    expect(press()).toBe(false);
    const detach = attachHandler(save, () => callCount++);
    expect(press()).toBe(true);
    detach();
    unbind();
    expect(callCount).toBe(1);
  });
});

describe("keys that belong to something else", () => {
  const { save } = defineCommands("test-overlay", { save: { label: msg`Sichern`, keys: ["Mod+S"] } });
  /** Presses Ctrl+S with the focus on `target`; says whether a command took the key. */
  const pressSaveOn = (target: Element) => {
    const event = new KeyboardEvent("keydown", {
      key: "s",
      code: "KeyS",
      ctrlKey: true,
      cancelable: true,
      bubbles: true,
    });
    target.dispatchEvent(event);
    return event.defaultPrevented;
  };

  it.each`
    overlay                                                           | scenario
    ${'<dialog open><button type="button">OK</button></dialog>'}      | ${"an open dialog"}
    ${'<div role="menu"><button role="menuitem">Eins</button></div>'} | ${"a menu with the focus in it"}
  `("wait while $scenario holds the keys, and apply again afterwards", ({ overlay }) => {
    // Given: a command with a handler, and the overlay with the focus in it
    const unbind = bindKeys([save], "linux");
    let callCount = 0;
    const detach = attachHandler(save, () => callCount++);
    const host = document.createElement("div");
    host.innerHTML = overlay;
    document.body.append(host);
    const button = host.querySelector("button")!;
    button.focus();
    // When: the key is pressed
    // Then: the command does not run and the key stays with the browser
    expect(pressSaveOn(button)).toBe(false);
    // When: the overlay is gone
    host.remove();
    // Then: the key runs the command again
    expect(pressSaveOn(document.body)).toBe(true);
    detach();
    unbind();
    expect(callCount).toBe(1);
  });
  it("leave Space on a button to the button", () => {
    const { play } = defineCommands("test-space", { play: { label: msg`Abspielen`, keys: ["Space"] } });
    const unbind = bindKeys([play], "linux");
    let callCount = 0;
    const detach = attachHandler(play, () => callCount++);
    const button = document.createElement("button");
    document.body.append(button);
    const pressSpaceOn = (target: Element) =>
      target.dispatchEvent(new KeyboardEvent("keydown", { key: " ", code: "Space", bubbles: true, cancelable: true }));
    // When: Space on the button, then on the page
    pressSpaceOn(button);
    pressSpaceOn(document.body);
    // Then: only the press on the page plays
    expect(callCount).toBe(1);
    button.remove();
    detach();
    unbind();
  });
});

describe("Labels", () => {
  beforeEach(() => setLocale("de"));
  const azerty = new Map([["Digit1", "&"]]);

  it.each`
    key               | system       | language | layout    | text
    ${"Mod+Z"}        | ${"windows"} | ${"de"}  | ${null}   | ${"Strg+Z"}
    ${"Mod+Shift+Z"}  | ${"linux"}   | ${"de"}  | ${null}   | ${"Strg+Umschalt+Z"}
    ${"Mod+Shift+Z"}  | ${"windows"} | ${"en"}  | ${null}   | ${"Ctrl+Shift+Z"}
    ${"Mod+Shift+Z"}  | ${"mac"}     | ${"de"}  | ${null}   | ${"⇧⌘Z"}
    ${"Mod+[Digit1]"} | ${"windows"} | ${"de"}  | ${null}   | ${"Strg+1"}
    ${"Mod+[Digit1]"} | ${"windows"} | ${"de"}  | ${azerty} | ${"Strg+&"}
    ${"Space"}        | ${"linux"}   | ${"de"}  | ${null}   | ${"Leertaste"}
    ${"Mod+Enter"}    | ${"linux"}   | ${"de"}  | ${null}   | ${"Strg+↵"}
  `("$key on $system in $language: $text", ({ key, system, language, layout, text }) => {
    setLocale(language);
    expect(formatKeyLabel(key, system, layout, i18n)).toBe(text);
  });
});
