// @vitest-environment happy-dom
/**
 * The application menu as the UI builds it from its commands (`apps/desktop/src/renderer/shell/nativeMenu/menu.ts`,
 * `NativeMenu.tsx`), and the key notation of the menu (`commands/accelerator.ts`).
 */
import { i18n } from "@lingui/core";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { toAccelerator } from "../../../src/renderer/commands/index.ts";
import { setLocale } from "../../../src/renderer/i18n/index.ts";
import { ALL_COMMANDS } from "../../../src/renderer/shell/commands.ts";
import { getAppMenus, getMenuAction } from "../../../src/renderer/shell/nativeMenu/menu.ts";
import { getNativeText, setNativeTexts } from "../../../src/main/window/native-texts.ts";
import type { AppMenu, MenuEntry, ProjectInfo } from "../../../src/shared/api/index.ts";
import { NATIVE_TEXT_KEYS, type NativeTexts } from "../../../src/shared/native-texts.ts";
import { createFieldSession } from "../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { closeApps, openApp, settle } from "./shell-app.tsx";

type CommandEntry = Extract<MenuEntry, { kind: "command" }>;

const PROJECT: ProjectInfo = {
  path: "/tmp/zoo.feldspur",
  name: "Zoobesuche",
  sessions: [createFieldSession("s1", "Zoo, erster Tag", "2026-09-14")],
};

beforeEach(() => setLocale("de"));
afterEach(closeApps);

describe("key notation of the menu", () => {
  it.each`
    key                | accelerator
    ${"Mod+Z"}         | ${"CmdOrCtrl+Z"}
    ${"Mod+Shift+Z"}   | ${"CmdOrCtrl+Shift+Z"}
    ${"Mod+[Digit1]"}  | ${"CmdOrCtrl+1"}
    ${"Alt+[KeyG]"}    | ${"Alt+G"}
    ${"Mod+[Equal]"}   | ${"CmdOrCtrl+="}
    ${"Mod+[Slash]"}   | ${"CmdOrCtrl+/"}
    ${"+"}             | ${"Plus"}
    ${"-"}             | ${"-"}
    ${"F1"}            | ${"F1"}
    ${"Escape"}        | ${"Esc"}
    ${"Alt+ArrowLeft"} | ${"Alt+Left"}
    ${"Mod+Enter"}     | ${"CmdOrCtrl+Enter"}
  `("$key is written $accelerator", ({ key, accelerator }) => {
    expect(toAccelerator(key)).toBe(accelerator);
  });
});

describe("menus built from the commands", () => {
  it("has the usual menus in the UI language, on the Mac with the app's own menu in front", () => {
    expect(getAppMenus(i18n, "windows", new Set()).map((menu) => menu.label)).toEqual([
      "Datei",
      "Bearbeiten",
      "Ansicht",
      "Fenster",
      "Hilfe",
    ]);
    const mac = getAppMenus(i18n, "mac", new Set());
    expect(mac.map((menu) => [menu.label, menu.role])).toEqual([
      ["Feldspur", "appMenu"],
      ["Datei", undefined],
      ["Bearbeiten", "editMenu"],
      ["Ansicht", undefined],
      ["Fenster", "windowMenu"],
      ["Hilfe", "help"],
    ]);
    // On the Mac “Über Feldspur” (about) belongs to the app's menu, elsewhere to the help menu
    const getRoles = (menu: AppMenu | undefined) =>
      menu?.entries.flatMap((item) => (item.kind === "role" ? [item.role] : []));
    expect(getRoles(mac[0])).toContain("about");
    expect(getRoles(mac.at(-1))).not.toContain("about");
    expect(getRoles(getAppMenus(i18n, "windows", new Set()).at(-1))).toContain("about");
    // And quitting belongs to the app's menu on the Mac, to “Datei” (file) elsewhere
    expect(getRoles(mac[1])).not.toContain("quit");
    expect(getRoles(getAppMenus(i18n, "windows", new Set())[0])).toContain("quit");
  });

  it("offers every registered command, each once, but one entry for a series of like keys", () => {
    const ids = getCommands(getAppMenus(i18n, "linux", new Set())).map((item) => item.id);
    const commandsWithEntry = ALL_COMMANDS.filter((command) => !command.isOneOfKeySeries);
    expect([...ids].sort()).toEqual(commandsWithEntry.map((command) => command.id).sort());
    expect(ids).not.toContain("rooms/preview.soloTrack3");
  });

  it("names a command and its key like the window does, and greys out what does not apply", () => {
    const menus = getAppMenus(i18n, "linux", new Set(["app.search"]));
    expect(findEntry(menus, "app.search")).toEqual({
      kind: "command",
      id: "app.search",
      label: "Suchen",
      accelerator: "CmdOrCtrl+K",
      enabled: true,
    });
    expect(findEntry(menus, "app.room.timeline")).toMatchObject({
      label: "Zeitachse",
      accelerator: "CmdOrCtrl+2",
      enabled: false,
    });
    expect(findEntry(menus, "app.cite")).toMatchObject({ accelerator: undefined, enabled: false });
    // Undo and redo stay available: in a text field they act on the typing
    expect(findEntry(menus, "app.undo")?.enabled).toBe(true);
    expect(findEntry(menus, "app.redo")?.enabled).toBe(true);
  });

  it.each`
    platform   | commandId                               | accelerator
    ${"linux"} | ${"rooms/timeline.togglePlayback"}      | ${"Space"}
    ${"mac"}   | ${"rooms/timeline.togglePlayback"}      | ${undefined}
    ${"linux"} | ${"rooms/transcription.togglePlayback"} | ${"F4"}
    ${"mac"}   | ${"rooms/transcription.togglePlayback"} | ${undefined}
    ${"mac"}   | ${"rooms/timeline.removeAnchor"}        | ${undefined}
    ${"mac"}   | ${"app.undo"}                           | ${"CmdOrCtrl+Z"}
  `(
    "on $platform shows $accelerator for $commandId, so the Mac's menu takes no key typed into a field",
    ({ platform, commandId, accelerator }) => {
      expect(findEntry(getAppMenus(i18n, platform, new Set()), commandId)?.accelerator).toBe(accelerator);
    },
  );

  it("is in English when the UI is", () => {
    setLocale("en");
    const menus = getAppMenus(i18n, "linux", new Set());
    expect(menus.map((menu) => menu.label)).toEqual(["File", "Edit", "View", "Window", "Help"]);
    expect(findEntry(menus, "app.undo")?.label).toBe("Undo");
  });
});

describe("choosing an entry", () => {
  it("runs the command, and in a text field undo and redo act on the typing", () => {
    const field = document.createElement("textarea");
    document.body.append(field);
    expect(getMenuAction("app.undo", document.body)).toEqual({ run: expect.objectContaining({ id: "app.undo" }) });
    expect(getMenuAction("app.undo", field)).toEqual({ edit: "undo" });
    expect(getMenuAction("app.redo", field)).toEqual({ edit: "redo" });
    // Everything else runs from a text field too: the menu was chosen on purpose
    expect(getMenuAction("app.search", field)).toEqual({ run: expect.objectContaining({ id: "app.search" }) });
    expect(getMenuAction("app.unknown", field)).toBeNull();
    field.remove();
  });

  it("looks into a frame of the app: typing in the embedded viewer's search field is typing too", () => {
    // Given: the frame holds the focus as the app's document sees it, inside it first a line, then the search field
    // (the DOM stand-in loads no frames: a document of its own stands for the frame's page)
    const frame = document.createElement("iframe");
    const frameDocument = document.implementation.createHTMLDocument();
    Object.defineProperty(frame, "contentDocument", { value: frameDocument });
    const searchField = frameDocument.createElement("input");
    frameDocument.body.append(searchField);
    // Then: with the focus on the frame's page, undo is the app's
    expect(getMenuAction("app.undo", frame)).toEqual({ run: expect.objectContaining({ id: "app.undo" }) });
    // When: the search field holds it
    searchField.focus();
    expect(frameDocument.activeElement).toBe(searchField);
    expect(getMenuAction("app.undo", frame)).toEqual({ edit: "undo" });
  });

  it("the app sends its menu, sends it again in another language, and runs what the menu reports", async () => {
    // Given: the app with a project, and the main process as the menu's other end
    const sent: AppMenu[][] = [];
    let choose: (id: string) => void = () => {};
    const editText = vi.fn(async () => {});
    await openApp("/overview", PROJECT, {
      setMenu: async (menus) => void sent.push(menus),
      onMenuCommand: (callback) => {
        choose = callback;
        return () => {};
      },
      editText,
    });
    // Then: the menu is there and knows which commands apply on this page
    expect(findEntry(sent.at(-1)!, "app.keys")).toMatchObject({
      label: "Alle Tasten",
      accelerator: "F1",
      enabled: true,
    });
    // When: the language changes
    await act(async () => {
      setLocale("en");
      await settle();
    });
    // Then: the menu is sent again in English
    expect(findEntry(sent.at(-1)!, "app.keys")?.label).toBe("All shortcuts");
    // When: “All shortcuts” is chosen in the menu
    await act(async () => {
      choose("app.keys");
      await settle();
    });
    // Then: the sheet with all keys opens
    expect(document.querySelector("dialog[open] h1")?.textContent).toBe("All shortcuts");
    // When: undo is chosen while typing
    const field = document.createElement("input");
    document.body.append(field);
    field.focus();
    choose("app.undo");
    // Then: the typing in the field is undone, not a step of the project
    expect(editText).toHaveBeenCalledWith("undo");
    field.remove();
  });
  it("a menu the main process does not take is reported as a message, not lost", async () => {
    // Given: a main process that refuses the menu
    // When: the app sends it
    await openApp("/overview", PROJECT, {
      setMenu: async () => {
        throw new TypeError("menu refused");
      },
    });
    // Then: a message about the failure appears
    expect(document.querySelectorAll('[data-toast][data-tone="bad"]').length).toBeGreaterThan(0);
  });
});

describe("texts of the system's own windows", () => {
  it("the app sends every text in its language, again in another language, keeping what the main process fills in", async () => {
    // Given: the app, and the main process as the other end
    const sent: NativeTexts[] = [];
    await openApp("/overview", PROJECT, { setNativeTexts: async (texts) => void sent.push(texts) });
    // Then: every text is there in German
    expect(Object.keys(sent.at(-1)!).sort()).toEqual(Object.keys(NATIVE_TEXT_KEYS).sort());
    expect(sent.at(-1)).toMatchObject({
      newProject: "Neues Feldspur-Projekt",
      chooseOriginalFile: "Originaldatei für {label} ({fileName}) wählen",
    });
    // When: the language changes
    await act(async () => {
      setLocale("en");
      await settle();
    });
    // Then: the texts of the system's windows are sent again in English
    expect(sent.at(-1)).toMatchObject({
      newProject: "New Feldspur project",
      chooseOriginalFile: "Choose the original file for {label} ({fileName})",
    });
    // When: the main process words the dialog for one original
    setNativeTexts(sent.at(-1)!);
    // Then: the sentence names the original and its file in English
    expect(getNativeText("chooseOriginalFile", { label: "V-02", fileName: "clip.mp4" })).toBe(
      "Choose the original file for V-02 (clip.mp4)",
    );
  });
});

describe("the UI's language for native date fields", () => {
  it("is reported when the app starts and again when it changes", async () => {
    const rememberUILocale = vi.fn(async () => {});
    await openApp("/overview", PROJECT, { rememberUILocale: rememberUILocale });
    expect(rememberUILocale).toHaveBeenLastCalledWith("de");
    await act(async () => {
      setLocale("en");
      await settle();
    });
    expect(rememberUILocale).toHaveBeenLastCalledWith("en");
  });
});

function findEntry(menus: AppMenu[], id: string) {
  return getCommands(menus).find((item) => item.id === id);
}

function getCommands(menus: AppMenu[]) {
  return menus.flatMap((menu) => menu.entries).filter((entry): entry is CommandEntry => entry.kind === "command");
}
