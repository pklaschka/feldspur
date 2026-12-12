// @vitest-environment happy-dom
/**
 * Choosing several files in the room “Material” (`apps/desktop/src/renderer/rooms/material/SelectionBar.tsx`): the
 * boxes in the rows and above a device's files, the bar that appears, and what it does to all chosen files at once.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { SessionView } from "../src/shared/api.ts";
import { PROJECT, SESSION_ID, VIEW } from "../src/renderer/gallery/fixtures.ts";
import { setLocale } from "../src/renderer/i18n/index.ts";
import { resetRoomStores } from "../src/renderer/platform/index.ts";
import { getChosenRows, getKindToSwitchAllTo } from "../src/renderer/rooms/material/fileTasks.ts";
import { click, closeApps, openApp, press, settle, type } from "./shell-app.tsx";

const view = VIEW as SessionView;
const ROOM = `/session/${SESSION_ID}/material`;
const rows = (...ids: string[]) => getChosenRows(view, ids);

beforeEach(() => setLocale("de"));
afterEach(() => {
  closeApps();
  resetRoomStores();
});

const line = (id: string) => document.querySelector(`main #file-${id}`)!;
const box = (id: string) => line(id).querySelector<HTMLInputElement>('input[type="checkbox"]')!;
const bar = () => document.querySelector('main section[aria-label="Auswahl"]');
const count = () => bar()?.querySelector('[role="status"]')?.textContent;
const barButton = (text: string) =>
  [...bar()!.querySelectorAll("button")].find((button) => button.textContent.startsWith(text));
const openRoom = (calls: Parameters<typeof openApp>[2] = {}) =>
  openApp(ROOM, PROJECT, { getSession: async () => view, ...calls });
/** A click with Shift held, as the browser reports it to the box. */
const shiftClick = async (element: Element) => {
  element.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, shiftKey: true }));
  await settle();
};

describe("what several files can do together", () => {
  it("switches photos to diary pages and diary pages to photos, but not a mix", () => {
    expect(getKindToSwitchAllTo(rows("f14"))).toBe("diary");
    expect(getKindToSwitchAllTo(rows("t1", "t1b"))).toBe("photo");
    expect(getKindToSwitchAllTo(rows("f14", "t1"))).toBeNull();
    expect(getKindToSwitchAllTo(rows("f14", "v1"))).toBeNull();
  });

  it("forgets chosen files that are no longer in the session", () => {
    expect(rows("v1", "gone").map((row) => row.id)).toEqual(["v1"]);
  });
});

describe("choosing files in the list", () => {
  it("shows the bar instead of the filters as soon as a file is chosen", async () => {
    await openRoom();
    expect(bar()).toBeNull();
    await click(box("v1"));
    expect(count()).toBe("1 Datei gewählt");
    expect(document.querySelector('main [role="radiogroup"]')).toBeNull();
    expect(line("v1").hasAttribute("data-chosen")).toBe(true);
  });

  it("chooses a range with Shift, across what lies between", async () => {
    await openRoom();
    await click(box("v1"));
    await shiftClick(box("v4"));
    expect(count()).toBe("3 Dateien gewählt");
    expect(box("v2").checked).toBe(true);
  });

  it("chooses and lets go all shown files of a device with the box above them", async () => {
    await openRoom();
    const all = line("a1").closest("table")!.querySelector<HTMLInputElement>('thead input[type="checkbox"]')!;
    await click(all);
    expect(count()).toBe("2 Dateien gewählt");
    await click(box("a1"));
    expect(all.indeterminate).toBe(true);
    await click(all);
    await click(all);
    expect(bar()).toBeNull();
  });

  it("lets everything go with “Auswahl aufheben”", async () => {
    await openRoom();
    await click(box("v1"));
    await click(barButton("Auswahl aufheben"));
    expect(bar()).toBeNull();
    expect(box("v1").checked).toBe(false);
  });

  it("lets everything go with Esc, but leaves Esc to an open dialog", async () => {
    await openRoom();
    await click(box("v1"));
    // Given: the dialog for another session lies on top
    await click(barButton("Anderer Einsatz"));
    await press({ key: "Escape", code: "Escape" });
    expect(count()).toBe("1 Datei gewählt");
    // When: the dialog is closed and Esc is pressed again
    document.querySelector<HTMLDialogElement>("dialog[open]")!.close();
    await settle();
    await press({ key: "Escape", code: "Escape" });
    expect(bar()).toBeNull();
  });

  it("rolls a file into view that has just come into the list", async () => {
    // Given: a session that shows every file but one
    const before = { ...view, rows: view.rows.filter((row) => row.id !== "v2") };
    const scrolled: string[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this.id);
    };
    await openRoom({ getSession: async () => before, removeSources: async () => view });
    expect(scrolled).toEqual([]);
    // When: a step answers with a view that holds the missing file
    await click(box("v1"));
    await click(barButton("Aus dem Einsatz nehmen"));
    // Then: only the new file is rolled to
    expect(scrolled).toEqual(["file-v2"]);
  });
});

describe("the bar of chosen files", () => {
  it("takes all chosen files out as one step and lets the selection go", async () => {
    const removeSources = vi.fn(async (_ids: string[]) => view);
    await openRoom({ removeSources });
    await click(box("v1"));
    await click(box("v2"));
    await click(barButton("Aus dem Einsatz nehmen"));
    await settle();
    expect(removeSources).toHaveBeenCalledWith(["v1", "v2"]);
    expect(bar()).toBeNull();
  });

  it("puts them under another device, leaving out the one that holds them all", async () => {
    const moveSources = vi.fn(async (_ids: string[], _to: string | { newLabel: string }) => view);
    await openRoom({ moveSources });
    await click(box("v1"));
    await click(box("v2"));
    await click(barButton("Anderes Gerät"));
    const devices = [...bar()!.querySelectorAll('[role="menuitem"]')];
    expect(devices.map((entry) => entry.textContent)).toEqual([
      "Rekorder",
      "Handy Testperson A",
      "Fotos Gehege",
      "Tagebuch",
      "Neues Gerät…",
    ]);
    await click(devices[0]);
    await settle();
    expect(moveSources).toHaveBeenCalledWith(["v1", "v2"], "recorder");
  });

  it("asks for a name and creates one new device for all of them", async () => {
    const moveSources = vi.fn(async (_ids: string[], _to: string | { newLabel: string }) => view);
    await openRoom({ moveSources });
    await click(box("v1"));
    await click(box("v2"));
    await click(barButton("Anderes Gerät"));
    await click([...bar()!.querySelectorAll('[role="menuitem"]')].at(-1));
    const dialog = document.querySelector("dialog[open]")!;
    expect(dialog.textContent).toContain("2 Dateien gehören danach zum gewählten Gerät");
    await click([...dialog.querySelectorAll('input[type="radio"]')].at(-1));
    await type(dialog.querySelector<HTMLInputElement>('input:not([type="radio"])')!, "Leihkamera");
    await click(dialog.querySelector('button[type="submit"]'));
    await settle();
    expect(moveSources).toHaveBeenCalledWith(["v1", "v2"], { newLabel: "Leihkamera" });
  });

  it("offers to treat images as diary pages only when all chosen files are photos", async () => {
    const setSourcesKind = vi.fn(async (_ids: string[], _kind: "diary" | "photo") => view);
    await openRoom({ setSourcesKind });
    await click(box("f14"));
    await click(barButton("Als Tagebuchseiten führen"));
    await settle();
    expect(setSourcesKind).toHaveBeenCalledWith(["f14"], "diary");
    await click(box("f14"));
    await click(box("v1"));
    expect(barButton("Als Tagebuchseiten führen")).toBeUndefined();
  });
});

/** A drag event of the given kind carrying the given types, as the list sends it. */
const drag = async (element: Element, kind: string, types: string[]) => {
  const event = new Event(kind, { bubbles: true, cancelable: true });
  const data = { types, setData: vi.fn(), setDragImage: vi.fn(), effectAllowed: "", dropEffect: "" };
  Object.defineProperty(event, "dataTransfer", { value: data });
  element.dispatchEvent(event);
  await settle();
  return data;
};
const CHOSEN = ["application/x-feldspur-chosen"];
const device = (position: number) => document.querySelector(`main section:nth-of-type(${position})`)!;

describe("dragging the chosen files", () => {
  it("lets only chosen rows be dragged and marks the drag as one of the list", async () => {
    await openRoom();
    await click(box("v1"));
    expect(line("v1").getAttribute("draggable")).toBe("true");
    expect(line("v2").hasAttribute("draggable")).toBe(false);
    const data = await drag(line("v1"), "dragstart", []);
    expect(data.setData).toHaveBeenCalledWith(CHOSEN[0], "chosen");
  });

  it("says on a device what letting go does, and moves the files there on the drop", async () => {
    // Given: two videos of the tripod's camera are chosen
    const moveSources = vi.fn(async (_ids: string[], _to: string | { newLabel: string }) => view);
    await openRoom({ moveSources });
    await click(box("v1"));
    await click(box("v2"));

    // When: they hover over the recorder (the bar is the first section, the recorder the second)
    await drag(device(2), "dragover", CHOSEN);
    // Then
    expect(device(2).textContent).toContain("Loslassen legt 2 Dateien zu diesem Gerät.");

    // When: dropped
    await drag(device(2), "drop", CHOSEN);
    expect(moveSources).toHaveBeenCalledWith(["v1", "v2"], "recorder");
    expect(bar()).toBeNull();
  });

  it("takes no drop on the device that holds all chosen files, and none of files from the system", async () => {
    const moveSources = vi.fn(async (_ids: string[], _to: string | { newLabel: string }) => view);
    await openRoom({ moveSources });
    await click(box("v1"));
    await drag(device(3), "drop", CHOSEN);
    await drag(device(2), "drop", ["Files"]);
    expect(moveSources).not.toHaveBeenCalled();
  });

  it("asks for the name of a new device when the files are dropped on its zone", async () => {
    await openRoom();
    await click(box("v1"));
    const zone = [...document.querySelectorAll("main button")].find((button) =>
      button.textContent.startsWith("Neues Gerät:"),
    )!;
    await drag(zone, "drop", CHOSEN);
    const dialog = document.querySelector("dialog[open]")!;
    expect(dialog.querySelector<HTMLInputElement>('input[type="radio"]:checked')).not.toBeNull();
    expect(dialog.querySelector('input:not([type="radio"])')).not.toBeNull();
  });
});
