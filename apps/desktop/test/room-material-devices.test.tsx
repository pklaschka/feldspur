// @vitest-environment happy-dom
/**
 * The menu of a device in the room “Material” (`apps/desktop/src/renderer/rooms/material/DeviceMenu.tsx`): renaming
 * in place, the dialogs for person, time zone and merging, and the entries that act at once.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { SessionView } from "../src/shared/api.ts";
import { PROJECT, SESSION_ID, VIEW } from "../src/renderer/gallery/fixtures.ts";
import { RESEARCHERS } from "../src/renderer/gallery/researchers.tsx";
import { setLocale } from "../src/renderer/i18n/index.ts";
import { resetRoomStores } from "../src/renderer/platform/index.ts";
import { click, closeApps, openApp, settle, toasts, type } from "./shell-app.tsx";

const view = VIEW as SessionView;
const ROOM = `/session/${SESSION_ID}/material`;
/** The phone: its files carry UTC timestamps, and one of them is confirmed. */
const PHONE = view.allDevices.find((device) => device.id === "phone")!;

beforeEach(() => setLocale("de"));
afterEach(() => {
  closeApps();
  resetRoomStores();
});

const sheet = () =>
  [...document.querySelectorAll("main section")].find(
    (section) => section.querySelector("h2")?.textContent === PHONE.label,
  )!;
const entries = () => [...sheet().querySelectorAll('header [role="menuitem"]')];
const dialog = () => document.querySelector("dialog[open]")!;
const submit = () => click(dialog().querySelector('button[type="submit"]'));
/** Opens the phone's menu and chooses the entry with this text. */
const choose = async (text: string) => {
  await click(sheet().querySelector('header button[aria-haspopup="menu"]'));
  await click(entries().find((entry) => entry.textContent.startsWith(text)));
};
/** Presses a key in a field. */
const key = async (field: Element, name: string) => {
  field.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true }));
  await settle();
};
const open = (calls: Parameters<typeof openApp>[2] = {}) =>
  openApp(ROOM, PROJECT, { getSession: async () => view, researchers: async () => RESEARCHERS, ...calls });

describe("the menu of a device", () => {
  it("lists what can be done with the device and says what is set", async () => {
    await open();
    await click(sheet().querySelector('header button[aria-haspopup="menu"]'));
    expect(entries().map((entry) => entry.textContent)).toEqual([
      "Umbenennen",
      "Person zuordnen…TA",
      "Zeitzone der Geräteuhr…",
      "Mit anderem Gerät zusammenlegen…",
      "Zeitbelege neu lesen",
      "Bestätigung entfernen (1 Datei)",
      "Gerät aus dem Einsatz nehmen",
    ]);
  });

  it("leaves out what concerns a clock for the diary, which has none", async () => {
    await open();
    const diary = [...document.querySelectorAll("main section")].find(
      (section) => section.querySelector("h2")?.textContent === "Tagebuch",
    )!;
    await click(diary.querySelector('header button[aria-haspopup="menu"]'));
    expect([...diary.querySelectorAll('header [role="menuitem"]')].map((entry) => entry.textContent)).toEqual([
      "Umbenennen",
      "Person zuordnen…TA",
      "Mit anderem Gerät zusammenlegen…",
      "Gerät aus dem Einsatz nehmen",
    ]);
  });

  it("has no menu for the files that belong to no device", async () => {
    const loose = { ...view, rows: view.rows.map((row) => (row.id === "f12" ? { ...row, deviceId: null } : row)) };
    await open({ getSession: async () => loose });
    const last = [...document.querySelectorAll("main section")].at(-1)!;
    expect(last.querySelector("h2")?.textContent).toBe("Ohne Gerät");
    expect(last.querySelector('header button[aria-haspopup="menu"]')).toBeNull();
  });
});

describe("renaming a device", () => {
  it("turns the name into a field and saves on Enter", async () => {
    // Given
    const renameDevice = vi.fn(async (_id: string, _label: string) => view);
    await open({ renameDevice });
    // When: “Umbenennen”, a new name, Enter
    await choose("Umbenennen");
    const field = sheet().querySelector<HTMLInputElement>("h2 input")!;
    expect(field.value).toBe(PHONE.label);
    await type(field, "Pixel");
    await key(field, "Enter");
    await settle();
    // Then: the new name was sent and the field is gone
    expect(renameDevice).toHaveBeenCalledWith("phone", "Pixel");
    expect(sheet().querySelector("h2 input")).toBeNull();
  });

  it("leaves the list where it is when the address points at a file", async () => {
    // Given: the address points at a file, which was scrolled into view once
    const scrolled = vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => {});
    // The marked file's row changes with the step; equal rows the cache would keep as they were.
    const renamed = { ...view, rows: view.rows.map((row) => (row.id === "f12" ? { ...row, label: "F-012a" } : row)) };
    await openApp(`${ROOM}?source=f12`, PROJECT, {
      getSession: async () => view,
      researchers: async () => RESEARCHERS,
      renameDevice: async () => renamed,
    });
    expect(scrolled).toHaveBeenCalledTimes(1);
    // When: a change brings a new view of the session
    await choose("Umbenennen");
    await type(sheet().querySelector<HTMLInputElement>("h2 input")!, "Pixel");
    await key(sheet().querySelector("h2 input")!, "Enter");
    await settle();
    // Then: the list does not jump back to that file
    expect(scrolled).toHaveBeenCalledTimes(1);
    scrolled.mockRestore();
  });

  it("keeps the name on Esc", async () => {
    const renameDevice = vi.fn(async () => view);
    await open({ renameDevice });
    await choose("Umbenennen");
    await type(sheet().querySelector<HTMLInputElement>("h2 input")!, "Pixel");
    await key(sheet().querySelector("h2 input")!, "Escape");
    expect(renameDevice).not.toHaveBeenCalled();
    expect(sheet().querySelector("h2")?.textContent).toBe(PHONE.label);
  });
});

describe("the dialogs of a device", () => {
  it("names who carried the device", async () => {
    // Given: the phone is carried by Testperson A
    const setDevicePerson = vi.fn(async (_id: string, _personId: string | null) => view);
    await open({ setDevicePerson });
    await choose("Person zuordnen");
    const radios = () => [...dialog().querySelectorAll<HTMLInputElement>('input[type="radio"]')];
    expect(radios().map((radio) => radio.checked)).toEqual([true, false, false, false]);
    // When: Testperson B is chosen and sent
    await click(radios()[1]);
    await submit();
    await settle();
    // Then
    expect(setDevicePerson).toHaveBeenCalledWith("phone", "p2");
    expect(document.querySelector("dialog[open]")).toBeNull();
  });

  it("names nobody with the last choice", async () => {
    const setDevicePerson = vi.fn(async (_id: string, _personId: string | null) => view);
    await open({ setDevicePerson });
    await choose("Person zuordnen");
    await click([...dialog().querySelectorAll('input[type="radio"]')].at(-1));
    await submit();
    await settle();
    expect(setDevicePerson).toHaveBeenCalledWith("phone", null);
  });

  it("saves only what changed about the clock", async () => {
    // Given: the phone's timestamps are read as UTC, its zone is the session's
    const setDeviceUtc = vi.fn(async (_id: string, _utc: boolean) => view);
    const setDeviceTimeZone = vi.fn(async (_id: string, _zone: string | null) => view);
    await open({ setDeviceUtc, setDeviceTimeZone });
    await choose("Zeitzone der Geräteuhr");
    expect(dialog().querySelector("select")!.value).toBe("");
    // When: they are to be read as local time
    await click(dialog().querySelectorAll('input[type="radio"]')[1]);
    await submit();
    await settle();
    // Then: only that setting was sent
    expect(setDeviceUtc).toHaveBeenCalledWith("phone", false);
    expect(setDeviceTimeZone).not.toHaveBeenCalled();
  });

  it("asks only a device with UTC timestamps how to read them", async () => {
    const plain = { ...view, allDevices: view.allDevices.map((d) => ({ ...d, hasUtcStamps: false })) };
    await open({ getSession: async () => plain });
    await choose("Zeitzone der Geräteuhr");
    expect(dialog().querySelector('input[type="radio"]')).toBeNull();
  });

  it("merges the device into the chosen one and asks for a choice first", async () => {
    // Given
    const mergeDevices = vi.fn(async (_from: string, _into: string) => view);
    await open({ mergeDevices });
    await choose("Mit anderem Gerät zusammenlegen");
    // When: sent without a choice
    await submit();
    // Then: nothing happens but a request
    expect(mergeDevices).not.toHaveBeenCalled();
    expect(dialog().querySelector('[role="alert"]')?.textContent).toContain("Wähl das Gerät");
    // When: the first other device is chosen
    await click(dialog().querySelector('input[type="radio"]'));
    await submit();
    await settle();
    // Then: the phone goes into the recorder
    expect(mergeDevices).toHaveBeenCalledWith("phone", "recorder");
  });
});

describe("entries that act at once", () => {
  it("takes the device out of the session", async () => {
    const removeDevice = vi.fn(async (_id: string) => ({
      ...view,
      allDevices: view.allDevices.filter((device) => device.id !== "phone"),
      rows: view.rows.filter((row) => row.deviceId !== "phone"),
    }));
    await open({ removeDevice });
    await choose("Gerät aus dem Einsatz nehmen");
    await settle();
    expect(removeDevice).toHaveBeenCalledWith("phone");
    expect(sheet()).toBeUndefined();
  });

  it("says so when re-reading found nothing new, and names originals it could not find", async () => {
    // Given: nothing differs
    const rereadDevice = vi.fn(async (_id: string) => ({ view, changed: 0, missing: [] as string[] }));
    await open({ rereadDevice });
    await choose("Zeitbelege neu lesen");
    await settle();
    expect(toasts().at(-1)).toContain("Die Zeitbelege stimmen schon mit den Dateien überein.");
    // When: two originals are missing
    rereadDevice.mockResolvedValueOnce({ view, changed: 1, missing: ["V-03", "F-001"] });
    await choose("Zeitbelege neu lesen");
    await settle();
    // Then
    expect(toasts().at(-1)).toContain("2 Originale nicht gefunden: V-03, F-001.");
  });
});
