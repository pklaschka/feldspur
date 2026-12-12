// @vitest-environment happy-dom
/**
 * The menu of a file in the room “Material” (`apps/desktop/src/renderer/rooms/material/FileMenu.tsx`): which entries
 * a kind of file gets, the dialogs that ask for a device, a page or a recording, and the entries that act at once.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { SessionView } from "../src/shared/api.ts";
import { PROJECT, SESSION_ID, VIEW } from "../src/renderer/gallery/fixtures.ts";
import { setLocale } from "../src/renderer/i18n/index.ts";
import { resetRoomStores } from "../src/renderer/platform/index.ts";
import { contextChoiceFor, pagesFor, predecessorsFor } from "../src/renderer/rooms/material/fileTasks.ts";
import { click, closeApps, openApp, settle, type } from "./shell-app.tsx";

const view = VIEW as SessionView;
const ROOM = `/session/${SESSION_ID}/material`;
const getRow = (id: string) => view.rows.find((candidate) => candidate.id === id)!;

beforeEach(() => setLocale("de"));
afterEach(() => {
  closeApps();
  resetRoomStores();
});

const getLine = (id: string) => document.querySelector(`main #file-${id}`)!;
const getEntries = (id: string) =>
  [...getLine(id).querySelectorAll('[role="menuitem"]')].map((entry) => entry.textContent);
const getDialog = () => document.querySelector("dialog[open]")!;
const getRadios = () => [...getDialog().querySelectorAll<HTMLInputElement>('input[type="radio"]')];
const getChoices = () => [...getDialog().querySelectorAll("fieldset label")].map((label) => label.textContent);
const submit = () => click(getDialog().querySelector('button[type="submit"]'));
/** Opens the menu of a file and chooses the entry with this text. */
const choose = async (id: string, text: string) => {
  await click(getLine(id).querySelector('button[aria-haspopup="menu"]'));
  await click(
    [...getLine(id).querySelectorAll('[role="menuitem"]')].find((entry) => entry.textContent.startsWith(text)),
  );
};
const openRoom = (calls: Parameters<typeof openApp>[2] = {}) =>
  openApp(ROOM, PROJECT, { getSession: async () => view, ...calls });

describe("what a file can hang on", () => {
  it("offers as pages the other images that are not themselves a further image", () => {
    const pages = pagesFor(getRow("f14"), view).map((page) => page.id);
    expect(pages).toContain("t1");
    expect(pages).not.toContain("t1b");
    expect(pages).not.toContain("f14");
    expect(pages).not.toContain("v1");
  });

  it("offers as predecessors the recordings nothing continues yet, those of the same device first", () => {
    // V-04 is already continued by V-05, so nothing else can continue it.
    const before = predecessorsFor(getRow("v2"), view).map((recording) => recording.id);
    expect(before).not.toContain("v4");
    expect(before).not.toContain("v2");
    expect(before.slice(0, 2).sort()).toEqual(["v1", "v5"]);
  });

  it("keeps recordings and further images of a page out of the context", () => {
    expect(contextChoiceFor(getRow("v1"), view)).toBe("recording");
    expect(contextChoiceFor(getRow("t1b"), view)).toBe("none");
    expect(contextChoiceFor(getRow("t2"), view)).toBe("back");
    expect(contextChoiceFor(getRow("f14"), view)).toBe("offer");
  });
});

describe("the menu of a file", () => {
  it("offers a photo what images can do", async () => {
    await openRoom();
    await click(getLine("f14").querySelector('button[aria-haspopup="menu"]'));
    expect(getEntries("f14")).toEqual([
      "Uhrzeit eintragen…",
      "Anderes Gerät…",
      "Als weiteres Bild zu einer Seite…",
      "Als Tagebuchseite führen",
      "Als Kontext führen",
      "In anderen Einsatz legen…",
      "Aus dem Einsatz nehmen",
    ]);
  });

  it("offers a recording that continues another to stop doing so, no context, and its missing original", async () => {
    await openRoom();
    await click(getLine("v5").querySelector('button[aria-haspopup="menu"]'));
    expect(getEntries("v5")).toEqual([
      "Uhrzeit eintragen…",
      "Anderes Gerät…",
      "Nicht mehr Fortsetzung von V-04",
      "Originaldatei wählen…",
      "In anderen Einsatz legen…",
      "Aus dem Einsatz nehmen",
    ]);
  });

  it("offers a further image of a page only to leave its page or the session", async () => {
    await openRoom();
    await click(getLine("t1b").querySelector('button[aria-haspopup="menu"]'));
    expect(getEntries("t1b")).toEqual(["Von Seite T-01 lösen", "Aus dem Einsatz nehmen"]);
  });
});

describe("entries of a file that act at once", () => {
  it("takes the file out of the session", async () => {
    const removeSource = vi.fn(async (_id: string) => ({ ...view, rows: view.rows.filter((r) => r.id !== "f14") }));
    await openRoom({ removeSource });
    await choose("f14", "Aus dem Einsatz nehmen");
    await settle();
    expect(removeSource).toHaveBeenCalledWith("f14");
    expect(document.querySelector("main #file-f14")).toBeNull();
  });

  it("keeps a photo as context and brings a context page back", async () => {
    const setContext = vi.fn(async (_key: string, _on: boolean) => view);
    await openRoom({ setContext });
    await choose("f14", "Als Kontext führen");
    expect(setContext).toHaveBeenLastCalledWith("source:f14", true);
    await choose("t2", "Zurück in die Chronologie");
    expect(setContext).toHaveBeenLastCalledWith("source:t2", false);
  });

  it("switches an image between photo and diary page, and detaches a recording and a further image", async () => {
    const setSourceKind = vi.fn(async (_id: string, _kind: "diary" | "photo") => view);
    const setFollows = vi.fn(async (_id: string, _prev: string | null) => view);
    const setPartOf = vi.fn(async (_id: string, _main: string | null) => view);
    await openRoom({ setSourceKind, setFollows, setPartOf });
    await choose("f14", "Als Tagebuchseite führen");
    expect(setSourceKind).toHaveBeenCalledWith("f14", "diary");
    await choose("v5", "Nicht mehr Fortsetzung");
    expect(setFollows).toHaveBeenCalledWith("v5", null);
    await choose("t1b", "Von Seite");
    expect(setPartOf).toHaveBeenCalledWith("t1b", null);
  });
});

describe("the dialogs of a file", () => {
  it("puts the file under another device", async () => {
    // Given: V-02 on the tripod's camera
    const moveSources = vi.fn(async (_ids: string[], _to: string | { newLabel: string }) => view);
    await openRoom({ moveSources });
    await choose("v2", "Anderes Gerät");
    // The file's own device is not offered; a new one is.
    expect(getChoices()).toEqual(["Rekorder", "Handy Testperson A", "Fotos Gehege", "Tagebuch", "Neues Gerät"]);
    // When: sent without a choice, then with the recorder
    await submit();
    expect(moveSources).not.toHaveBeenCalled();
    expect(getDialog().querySelector('[role="alert"]')?.textContent).toContain("Wähl das Zielgerät");
    await click(getRadios()[0]);
    await submit();
    await settle();
    // Then
    expect(moveSources).toHaveBeenCalledWith(["v2"], "recorder");
    expect(document.querySelector("dialog[open]")).toBeNull();
  });

  it("creates a new device for the file once it has a name", async () => {
    const moveSources = vi.fn(async (_ids: string[], _to: string | { newLabel: string }) => view);
    await openRoom({ moveSources });
    await choose("v2", "Anderes Gerät");
    await click(getRadios().at(-1));
    // When: sent without a name
    await submit();
    // Then: the field asks for one
    expect(moveSources).not.toHaveBeenCalled();
    expect(getDialog().textContent).toContain("Gib dem neuen Gerät einen Namen.");
    // When: named
    await type(getDialog().querySelector<HTMLInputElement>('input:not([type="radio"])')!, " GoPro ");
    await submit();
    await settle();
    // Then
    expect(moveSources).toHaveBeenCalledWith(["v2"], { newLabel: "GoPro" });
  });

  it("joins an image to the chosen page", async () => {
    const setPartOf = vi.fn(async (_id: string, _main: string | null) => view);
    await openRoom({ setPartOf });
    await choose("f14", "Als weiteres Bild");
    const page = getRadios().find((radio) => radio.closest("label")?.textContent.startsWith("T-01"))!;
    await click(page);
    await submit();
    await settle();
    expect(setPartOf).toHaveBeenCalledWith("f14", "t1");
  });

  it("lets a recording continue the chosen one, and starts afresh the next time it opens", async () => {
    const setFollows = vi.fn(async (_id: string, _prev: string | null) => view);
    await openRoom({ setFollows });
    await choose("v2", "Setzt eine Aufnahme fort");
    await click(getRadios()[0]);
    await submit();
    await settle();
    expect(setFollows).toHaveBeenCalledWith("v2", predecessorsFor(getRow("v2"), view)[0]!.id);
    // When: opened again
    await choose("v2", "Setzt eine Aufnahme fort");
    // Then: nothing is chosen
    expect(getRadios().some((radio) => radio.checked)).toBe(false);
  });
});
