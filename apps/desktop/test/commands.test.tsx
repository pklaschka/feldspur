// @vitest-environment happy-dom
/**
 * The command registry (`apps/desktop/src/renderer/commands`): rules for keys at registration, attaching and running
 * handlers, labels per system and language. How the keys behave on different keyboard layouts is checked by
 * `commands-layouts.test.ts`.
 */
import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  attachHandler,
  bindKeys,
  defineCommands,
  findConflicts,
  formatKeyLabel,
  getDialogCommandsProps,
  findKeyProblem,
  runCommand,
  type Command,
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
    ${"+"}             | ${true}
    ${"-"}             | ${true}
    ${"="}             | ${true}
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

  it("finds overlaps between a room and a part of it, not between two parts, and leaves out the pairs meant so", () => {
    // Given
    const { zoomIn } = defineCommands("rooms/c", { zoomIn: { label: msg`Größer`, keys: ["+"] } });
    const { zoomPage } = defineCommands("rooms/c/scan", { zoomPage: { label: msg`Größer`, keys: ["+"] } });
    const { zoomPhoto } = defineCommands("rooms/c/photo", { zoomPhoto: { label: msg`Größer`, keys: ["+"] } });
    // Then
    expect(findConflicts([zoomPage, zoomPhoto])).toEqual([]);
    expect(findConflicts([zoomIn, zoomPage])).toEqual([{ key: "+", ids: ["rooms/c.zoomIn", "rooms/c/scan.zoomPage"] }]);
    expect(findConflicts([zoomIn, zoomPage], [{ commands: [zoomPage, zoomIn], reason: "never both" }])).toEqual([]);
  });

  it("finds overlaps of a key that no label names", () => {
    const { zoomOn } = defineCommands("rooms/d", { zoomOn: { label: msg`Größer`, keys: ["+"], unshownKeys: ["="] } });
    const { equalize } = defineCommands("app", { equalize: { label: msg`Angleichen`, keys: ["="] } });
    expect(findConflicts([zoomOn, equalize])).toEqual([{ key: "=", ids: ["rooms/d.zoomOn", "app.equalize"] }]);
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

describe("keys of a room", () => {
  const { accept, stepBack, removeCard } = defineCommands("rooms/keys", {
    accept: { label: msg`Übernehmen`, keys: ["Enter"] },
    stepBack: { label: msg`Zurück`, keys: ["ArrowLeft"] },
    removeCard: { label: msg`Löschen`, keys: ["Delete"], appliesOverPopover: true },
  });
  const { help } = defineCommands("app", { help: { label: msg`Hilfe`, keys: ["F1"] } });
  let runIds: string[];
  let undo: (() => void)[];

  beforeEach(() => {
    runIds = [];
    const commands = [accept, stepBack, removeCard, help];
    undo = [bindKeys(commands, "linux")];
    for (const command of commands) undo.push(attachHandler(command, () => runIds.push(command.id)));
  });
  afterEach(() => {
    undo.forEach((stop) => stop());
    document.body.replaceChildren();
    vi.restoreAllMocks();
  });

  it.each`
    focused                                                  | ranIds                                          | scenario
    ${"<main tabindex='-1'></main>"}                         | ${["rooms/keys.accept", "rooms/keys.stepBack"]} | ${"the page itself"}
    ${"<button role='switch' aria-checked='true'></button>"} | ${["rooms/keys.stepBack"]}                      | ${"a switch"}
    ${"<div tabindex='0'></div>"}                            | ${["rooms/keys.stepBack"]}                      | ${"an area that scrolls"}
    ${"<div tabindex='0' data-own-arrow-keys='true'></div>"} | ${[]}                                           | ${"what moves by the arrow keys"}
  `("Enter and a bare arrow key with the focus on $scenario run $ranIds", ({ focused, ranIds }) => {
    // Given
    document.body.innerHTML = focused;
    const focusedElement = document.body.querySelector<HTMLElement>("[tabindex], button")!;
    focusedElement.focus();
    // When
    pressOn(focusedElement, "Enter");
    pressOn(focusedElement, "ArrowLeft");
    // Then
    expect(runIds).toEqual(ranIds);
  });

  it("wait while a popover is open, except the one that belongs to it and the keys of the app", () => {
    // Given: an open popover; happy-dom has no top layer, so the selector that asks for it is answered here
    const popover = document.createElement("div");
    const querySelector = document.querySelector.bind(document);
    vi.spyOn(document, "querySelector").mockImplementation((selector: string) =>
      selector.startsWith(":popover-open:not") ? popover : querySelector(selector),
    );
    // When
    for (const key of ["Enter", "ArrowLeft", "Delete", "F1"]) pressOn(document.body, key);
    // Then
    expect(runIds).toEqual(["rooms/keys.removeCard", "app.help"]);
  });

  function pressOn(target: Element, key: string) {
    target.dispatchEvent(new KeyboardEvent("keydown", { key, code: key, bubbles: true, cancelable: true }));
  }
});

describe("keys within a dialog that names commands", () => {
  const { play, skip, search } = defineCommands("rooms/lightbox", {
    play: { label: msg`Abspielen`, keys: ["F4"], keysInDialog: ["Space"], inInputs: true },
    skip: { label: msg`Springen`, keys: ["F9"], inInputs: true },
    search: { label: msg`Suchen`, keys: ["Mod+F"], inInputs: true },
  });
  let runIds: string[];
  let undo: (() => void)[];

  beforeEach(() => {
    runIds = [];
    const commands = [play, skip, search];
    undo = [
      bindKeys(commands, "linux"),
      ...commands.map((command) => attachHandler(command, () => runIds.push(command.id))),
    ];
  });
  afterEach(() => {
    undo.forEach((stop) => stop());
    document.body.replaceChildren();
  });

  it("run the named commands, and no others", () => {
    const { heading } = openDialog([play, skip]);
    pressOn(heading, { key: "F4" });
    pressOn(heading, { key: "F9" });
    pressOn(heading, { key: "f", code: "KeyF", ctrlKey: true });
    expect(runIds).toEqual([play.id, skip.id]);
  });

  it("run the keys meant for dialogs only there, and leave them to a button and to typing", () => {
    // Given, When: Space on the page without a dialog
    pressOn(document.body, { key: " ", code: "Space" });
    // Then
    expect(runIds).toEqual([]);
    // Given, When: a button and a field in the dialog
    const { dialog, heading } = openDialog([play]);
    for (const tagName of ["button", "input"]) {
      const control = dialog.appendChild(document.createElement(tagName));
      control.focus();
      pressOn(control, { key: " ", code: "Space" });
    }
    // Then
    expect(runIds).toEqual([]);
    // When: on the heading
    heading.focus();
    pressOn(heading, { key: " ", code: "Space" });
    // Then
    expect(runIds).toEqual([play.id]);
  });

  it("wait while a further dialog that does not name them lies above", () => {
    openDialog([play]);
    const { heading } = openDialog([]);
    pressOn(heading, { key: "F4" });
    pressOn(heading, { key: " ", code: "Space" });
    expect(runIds).toEqual([]);
  });

  function openDialog(commands: readonly Command[]) {
    const dialog = document.createElement("dialog");
    for (const [attribute, value] of Object.entries(getDialogCommandsProps(commands))) {
      dialog.setAttribute(attribute, value);
    }
    dialog.innerHTML = "<h1 tabindex='-1'>Groß</h1>";
    dialog.open = true;
    document.body.append(dialog);
    const heading = dialog.querySelector("h1")!;
    heading.focus();
    return { dialog, heading };
  }

  function pressOn(target: Element, init: KeyboardEventInit) {
    target.dispatchEvent(new KeyboardEvent("keydown", { code: init.key, ...init, bubbles: true, cancelable: true }));
  }
});

describe("the keys that play and skip, where nothing can be played", () => {
  it.each`
    key     | modifiers            | isKeptFromBrowser
    ${"F3"} | ${{}}                | ${true}
    ${"F4"} | ${{}}                | ${true}
    ${"F5"} | ${{}}                | ${true}
    ${"F8"} | ${{}}                | ${true}
    ${"F9"} | ${{}}                | ${true}
    ${"F4"} | ${{ altKey: true }}  | ${false}
    ${"F5"} | ${{ ctrlKey: true }} | ${false}
    ${"F6"} | ${{}}                | ${false}
  `(
    "$key with $modifiers on a list: kept from the browser $isKeptFromBrowser",
    ({ key, modifiers, isKeptFromBrowser }) => {
      // Given: a list, which the browser opens on F4
      const unbind = bindKeys([], "windows");
      const select = document.body.appendChild(document.createElement("select"));
      select.focus();
      const event = new KeyboardEvent("keydown", { key, code: key, ...modifiers, bubbles: true, cancelable: true });
      // When
      select.dispatchEvent(event);
      // Then
      expect(event.defaultPrevented).toBe(isKeptFromBrowser);
      select.remove();
      unbind();
    },
  );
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
    ${"-"}            | ${"linux"}   | ${"de"}  | ${null}   | ${"−"}
    ${"Shift+Tab"}    | ${"linux"}   | ${"de"}  | ${null}   | ${"Umschalt+Tab"}
  `("$key on $system in $language: $text", ({ key, system, language, layout, text }) => {
    setLocale(language);
    expect(formatKeyLabel(key, system, layout, i18n)).toBe(text);
  });
});
