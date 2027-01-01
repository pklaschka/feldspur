// @vitest-environment happy-dom
/**
 * The menu of a device in the room “Material” (`apps/desktop/src/renderer/rooms/material/devices/DeviceMenu.tsx`): renaming
 * in place, the dialogs for person, time zone and merging, and the entries that act at once.
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { RESEARCHERS } from "../../../../src/renderer/gallery/project/researchers.tsx";
import { setLocale } from "../../../../src/renderer/i18n/locale.ts";
import { resetRoomStores } from "../../../../src/renderer/platform/roomStore.ts";
import { splitFilesAtFold } from "../../../../src/renderer/rooms/material/model/devices.ts";
import { click, closeApps, fire, getToasts, openApp, settle, type } from "../../shell/shell-app.tsx";

const sessionView = SESSION_VIEW;
const ROOM = `/session/${SESSION_ID}/material`;
/** The phone: its files carry UTC timestamps, and one of them is confirmed. */
const PHONE = sessionView.allDevices.find((device) => device.id === "phone")!;

beforeEach(() => setLocale("de"));
afterEach(() => {
  closeApps();
  resetRoomStores();
});

describe("the menu of a device", () => {
  it("lists what can be done with the device and says what is set", async () => {
    await openRoom();
    await click(getPhoneSheet().querySelector('header button[aria-haspopup="menu"]'));
    expect(getDeviceMenuEntries().map((entry) => entry.textContent)).toEqual([
      "Umbenennen",
      "Person zuordnen…TA",
      "Zeitzone der Geräteuhr…",
      "Datum der Geräteuhr war falsch…",
      "Als Referenzuhr nehmen",
      "Mit anderem Gerät zusammenlegen…",
      "Zeitbelege neu lesen",
      "Bestätigung entfernen (1 Datei)",
      "Gerät aus dem Einsatz nehmen",
    ]);
  });

  it("makes the device the session's reference clock", async () => {
    const setAsReferenceClock = vi.fn(async () => SESSION_VIEW);
    await openRoom({ setAsReferenceClock });
    await click(getPhoneSheet().querySelector('header button[aria-haspopup="menu"]'));
    await click(getDeviceMenuEntries().find((entry) => entry.textContent === "Als Referenzuhr nehmen"));
    expect(setAsReferenceClock).toHaveBeenCalledWith("phone");
  });

  it("leaves out what concerns a clock for the diary, which has none", async () => {
    await openRoom();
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
    const loose = {
      ...sessionView,
      sources: sessionView.sources.map((source) => (source.id === "f12" ? { ...source, deviceId: null } : source)),
    };
    await openRoom({ getSession: async () => loose });
    const last = [...document.querySelectorAll("main section")].at(-1)!;
    expect(last.querySelector("h2")?.textContent).toBe("Ohne Gerät");
    expect(last.querySelector('header button[aria-haspopup="menu"]')).toBeNull();
  });
});

describe("the files of a device while files of other devices are dragged", () => {
  it.each`
    files        | shownFiles | aboveFold | belowFold | situation
    ${"abc"}     | ${"abc"}   | ${"abc"}  | ${""}     | ${"three files stay whole"}
    ${"abcde"}   | ${"abcde"} | ${"abc"}  | ${"de"}   | ${"the first three stay in view, the rest folds away"}
    ${"abcdefg"} | ${"d"}     | ${"abd"}  | ${"cefg"} | ${"folded photos fill the list up to three, in the order of all files"}
    ${"abcdefg"} | ${"cdef"}  | ${"cde"}  | ${"abfg"} | ${"a longer list folds beside photos that had no row"}
    ${""}        | ${""}      | ${""}     | ${""}     | ${"a device without files has none"}
  `("$situation", ({ files, shownFiles, aboveFold, belowFold }) => {
    const allFiles = [...files].map((sourceId) => ({
      source: { ...sessionView.sources[0]!, id: sourceId },
      isNested: false,
    }));
    const { filesAboveFold, filesBelowFold } = splitFilesAtFold({
      files: allFiles,
      shownFiles: allFiles.filter((file) => shownFiles.includes(file.source.id)),
    });
    expect(filesAboveFold.map((file) => file.source.id).join("")).toBe(aboveFold);
    expect(filesBelowFold.map((file) => file.source.id).join("")).toBe(belowFold);
  });
});

describe("renaming a device", () => {
  it("turns the name into a field and saves on Enter", async () => {
    // Given
    const renameDevice = vi.fn(async (_id: string, _label: string) => sessionView);
    await openRoom({ renameDevice });
    // When: “Umbenennen”, a new name, Enter
    await choose("Umbenennen");
    const field = getPhoneSheet().querySelector<HTMLInputElement>("h2 input")!;
    expect(field.value).toBe(PHONE.label);
    await type(field, "Pixel");
    await pressKey(field, "Enter");
    await act(settle);
    // Then: the new name was sent and the field is gone
    expect(renameDevice).toHaveBeenCalledWith("phone", "Pixel");
    expect(getPhoneSheet().querySelector("h2 input")).toBeNull();
  });

  it("leaves the list where it is when the address points at a file", async () => {
    // Given: the address points at a file, which was scrolled into view once
    const scrolled = vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => {});
    // The marked file's row changes with the step; equal rows the cache would keep as they were.
    const renamed = {
      ...sessionView,
      sources: sessionView.sources.map((source) => (source.id === "f12" ? { ...source, label: "F-012a" } : source)),
    };
    await openApp(`${ROOM}?source=f12`, PROJECT, {
      getSession: async () => sessionView,
      getResearchers: async () => RESEARCHERS,
      renameDevice: async () => renamed,
    });
    expect(scrolled).toHaveBeenCalledTimes(1);
    // When: a change brings a new view of the session
    await choose("Umbenennen");
    await type(getPhoneSheet().querySelector<HTMLInputElement>("h2 input")!, "Pixel");
    await pressKey(getPhoneSheet().querySelector("h2 input")!, "Enter");
    await act(settle);
    // Then: the list does not jump back to that file
    expect(scrolled).toHaveBeenCalledTimes(1);
    scrolled.mockRestore();
  });

  it("keeps the name on Esc", async () => {
    const renameDevice = vi.fn(async () => sessionView);
    await openRoom({ renameDevice });
    await choose("Umbenennen");
    await type(getPhoneSheet().querySelector<HTMLInputElement>("h2 input")!, "Pixel");
    await pressKey(getPhoneSheet().querySelector("h2 input")!, "Escape");
    expect(renameDevice).not.toHaveBeenCalled();
    expect(getPhoneSheet().querySelector("h2")?.textContent).toBe(PHONE.label);
  });
});

describe("the dialogs of a device", () => {
  it("names who carried the device", async () => {
    // Given: the phone is carried by Testperson A
    const setDevicePerson = vi.fn(async (_id: string, _personId: string | null) => sessionView);
    await openRoom({ setDevicePerson });
    await choose("Person zuordnen");
    const getRadioButtons = () => [...getOpenDialog().querySelectorAll<HTMLInputElement>('input[type="radio"]')];
    expect(getRadioButtons().map((radio) => radio.checked)).toEqual([true, false, false, false]);
    // When: Testperson B is chosen and sent
    await click(getRadioButtons()[1]);
    await submit();
    await act(settle);
    // Then
    expect(setDevicePerson).toHaveBeenCalledWith("phone", "p2");
    expect(document.querySelector("dialog[open]")).toBeNull();
  });

  it("names nobody with the last choice", async () => {
    const setDevicePerson = vi.fn(async (_id: string, _personId: string | null) => sessionView);
    await openRoom({ setDevicePerson });
    await choose("Person zuordnen");
    await click([...getOpenDialog().querySelectorAll('input[type="radio"]')].at(-1));
    await submit();
    await act(settle);
    expect(setDevicePerson).toHaveBeenCalledWith("phone", null);
  });

  it("saves only what changed about the clock", async () => {
    // Given: the phone's timestamps are read as UTC, its zone is the session's
    const setDeviceUTC = vi.fn(async (_id: string, _utc: boolean) => sessionView);
    const setDeviceTimeZone = vi.fn(async (_id: string, _zone: string | null) => sessionView);
    await openRoom({ setDeviceUTC, setDeviceTimeZone });
    await choose("Zeitzone der Geräteuhr");
    expect(getOpenDialog().querySelector("select")!.value).toBe("");
    // When: they are to be read as local time
    await click(getOpenDialog().querySelectorAll('input[type="radio"]')[1]);
    await submit();
    await act(settle);
    // Then: only that setting was sent
    expect(setDeviceUTC).toHaveBeenCalledWith("phone", false);
    expect(setDeviceTimeZone).not.toHaveBeenCalled();
  });

  it("asks only a device with UTC timestamps how to read them", async () => {
    const plain = {
      ...sessionView,
      allDevices: sessionView.allDevices.map((device) => ({
        ...device,
        hasUTCStamps: false,
        detectedStampMeaning: null,
      })),
    };
    await openRoom({ getSession: async () => plain });
    await choose("Zeitzone der Geräteuhr");
    expect(getOpenDialog().querySelector('input[type="radio"]')).toBeNull();
  });

  it("says how the recordings' timestamps were read and settles it for good", async () => {
    // Given: collecting took the phone's creation times for the end of recording
    const setDeviceStampMeaning = vi.fn(async (_id: string, _stampMeaning: string) => sessionView);
    await openRoom({ setDeviceStampMeaning });
    await choose("Zeitzone der Geräteuhr");
    const group = [...getOpenDialog().querySelectorAll("fieldset")].at(-1)!;
    expect(group.querySelector("legend")!.textContent).toBe("Zeitstempel der Aufnahmen meinen");
    expect(group.querySelector("label")!.textContent).toContain("erkannt: das Ende");
    // When: “Immer den Anfang” is chosen and sent
    await click(group.querySelectorAll('input[type="radio"]')[1]);
    await submit();
    await act(settle);
    // Then
    expect(setDeviceStampMeaning).toHaveBeenCalledWith("phone", "start");
  });

  it("merges the device into the chosen one and asks for a choice first", async () => {
    // Given
    const mergeDevices = vi.fn(async (_from: string, _into: string) => sessionView);
    await openRoom({ mergeDevices });
    await choose("Mit anderem Gerät zusammenlegen");
    // When: sent without a choice
    await submit();
    // Then: nothing happens but a request
    expect(mergeDevices).not.toHaveBeenCalled();
    expect(getOpenDialog().querySelector('[role="alert"]')?.textContent).toContain("Wähl das Gerät");
    // When: the first other device is chosen
    await click(getOpenDialog().querySelector('input[type="radio"]'));
    await submit();
    await act(settle);
    // Then: the phone goes into the recorder
    expect(mergeDevices).toHaveBeenCalledWith("phone", "recorder");
  });
});

describe("a clock that stood on a wrong day", () => {
  const getDateField = () => getOpenDialog().querySelector<HTMLInputElement>('input[type="date"]')!;

  it("says which day the clock shows and starts on the session's day", async () => {
    await openRoom();
    await choose("Datum der Geräteuhr war falsch");
    expect(getOpenDialog().textContent).toContain("Nach der Geräteuhr beginnt die erste Datei am 14.09.2026.");
    expect(getDateField().value).toBe("2026-09-14");
    expect(getOpenDialog().textContent).toContain("So zeigt es die Geräteuhr, nichts wird verschoben.");
  });

  it("moves the device's files by the days between the two", async () => {
    const setDeviceDateShift = vi.fn(async (_id: string, _days: number) => sessionView);
    await openRoom({ setDeviceDateShift });
    await choose("Datum der Geräteuhr war falsch");
    await type(getDateField(), "2026-09-16");
    expect(getOpenDialog().textContent).toContain("Alle 6 Dateien des Geräts rücken um 2 Tage nach vorn.");
    await submit();
    await act(settle);
    expect(setDeviceDateShift).toHaveBeenCalledWith("phone", 2);
    expect(document.querySelector("dialog[open]")).toBeNull();
  });

  it("takes an earlier correction back with the clock's own day", async () => {
    // Given: the phone was moved three days forward before
    const setDeviceDateShift = vi.fn(async (_id: string, _days: number) => sessionView);
    const corrected = {
      ...sessionView,
      allDevices: sessionView.allDevices.map((device) =>
        device.id === "phone" ? { ...device, dateShiftDays: 3 } : device,
      ),
    };
    await openRoom({ getSession: async () => corrected, setDeviceDateShift });
    await click(getPhoneSheet().querySelector('header button[aria-haspopup="menu"]'));
    expect(getDeviceMenuEntries().map((entry) => entry.textContent)).toContain(
      "Datum der Geräteuhr war falsch…berichtigt",
    );
    await click(getDeviceMenuEntries().find((entry) => entry.textContent.startsWith("Datum der Geräteuhr")));
    expect(getOpenDialog().textContent).toContain("am 11.09.2026.");
    expect(getDateField().value).toBe("2026-09-14");
    // When
    await click(
      [...getOpenDialog().querySelectorAll("form button")].find((button) =>
        button.textContent.startsWith("Wieder das Datum"),
      ),
    );
    await submit();
    await act(settle);
    // Then
    expect(setDeviceDateShift).toHaveBeenCalledWith("phone", 0);
  });

  it("is not offered for a device none of whose files has a time", async () => {
    const untimed = {
      ...sessionView,
      sources: sessionView.sources.map((source) =>
        source.deviceId === "phone" ? { ...source, startPlainDateTimeMs: null } : source,
      ),
    };
    await openRoom({ getSession: async () => untimed });
    await click(getPhoneSheet().querySelector('header button[aria-haspopup="menu"]'));
    const entry = getDeviceMenuEntries().find((candidate) => candidate.textContent.startsWith("Datum der Geräteuhr"))!;
    expect(entry.getAttribute("aria-disabled") ?? String((entry as HTMLButtonElement).disabled)).toBe("true");
  });
});

describe("diary entries that act at once", () => {
  it("takes the device out of the session", async () => {
    const removeDevice = vi.fn(async (_id: string) => ({
      ...sessionView,
      allDevices: sessionView.allDevices.filter((device) => device.id !== "phone"),
      sources: sessionView.sources.filter((source) => source.deviceId !== "phone"),
    }));
    await openRoom({ removeDevice });
    await choose("Gerät aus dem Einsatz nehmen");
    await act(settle);
    expect(removeDevice).toHaveBeenCalledWith("phone");
    expect(getPhoneSheet()).toBeUndefined();
  });

  it("says so when re-reading found nothing new, and names originals it could not find", async () => {
    // Given: nothing differs
    const rereadDevice = vi.fn(async (_id: string) => ({
      sessionView,
      changed: 0,
      missing: [] as string[],
    }));
    await openRoom({ rereadDevice });
    await choose("Zeitbelege neu lesen");
    await act(settle);
    expect(getToasts().at(-1)).toContain("Die Zeitbelege stimmen schon mit den Dateien überein.");
    // When: two originals are missing
    rereadDevice.mockResolvedValueOnce({ sessionView, changed: 1, missing: ["V-03", "F-001"] });
    await choose("Zeitbelege neu lesen");
    await act(settle);
    // Then
    expect(getToasts().at(-1)).toContain("2 Originale nicht gefunden: V-03, F-001.");
  });
});

function submit() {
  return click(getOpenDialog().querySelector('button[type="submit"]'));
}

function getOpenDialog() {
  return document.querySelector("dialog[open]")!;
}

/** Opens the phone's menu and chooses the entry with this text. */
async function choose(text: string) {
  await click(getPhoneSheet().querySelector('header button[aria-haspopup="menu"]'));
  await click(getDeviceMenuEntries().find((entry) => entry.textContent.startsWith(text)));
}

function getPhoneSheet() {
  return [...document.querySelectorAll("main section")].find(
    (section) => section.querySelector("h2")?.textContent === PHONE.label,
  )!;
}
function getDeviceMenuEntries() {
  return [...getPhoneSheet().querySelectorAll('header [role="menuitem"]')];
}

/** Presses a key in a field. */
function pressKey(field: Element, name: string) {
  return fire(field, new KeyboardEvent("keydown", { key: name, bubbles: true }));
}
function openRoom(calls: Parameters<typeof openApp>[2] = {}) {
  return openApp(ROOM, PROJECT, {
    getSession: async () => sessionView,
    getResearchers: async () => RESEARCHERS,
    ...calls,
  });
}
