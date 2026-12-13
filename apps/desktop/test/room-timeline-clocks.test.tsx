// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, the work area (`apps/desktop/src/renderer/rooms/timeline`): reading an offset typed by hand,
 * dividing it into days and rest, and the table of clocks as the user meets it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { toMilliseconds } from "@feldspur/core/time";
import type { SessionView } from "../src/shared/api.ts";
import { PROJECT, SESSION_ID, VIEW } from "../src/renderer/gallery/fixtures.ts";
import { formatOffsetDigits, setLocale } from "../src/renderer/i18n/index.ts";
import { getDeviceClockState, resetRoomStores } from "../src/renderer/platform/index.ts";
import { parseTypedOffsetDurationMs, splitTotalOffsetMs } from "../src/renderer/rooms/timeline/clockOffset.ts";
import { step, type TimelineState } from "../src/renderer/rooms/timeline/store.ts";
import { click, closeApps, fire, openApp, type } from "./shell-app.tsx";

const view = VIEW as SessionView;
const ROOM = `/session/${SESSION_ID}/timeline`;
const DAY_MS = toMilliseconds({ hours: 24 });

describe("offset typed by hand", () => {
  it("reads minutes and seconds, hours, digits without a colon and a fraction of a second", () => {
    expect(parseTypedOffsetDurationMs("1:03")).toBe(63_000);
    expect(parseTypedOffsetDurationMs("1:02:03")).toBe(3_723_000);
    expect(parseTypedOffsetDurationMs("103")).toBe(63_000);
    expect(parseTypedOffsetDurationMs(" 2:47,3 ")).toBe(167_300);
  });

  it.each`
    typed            | durationMs
    ${"1 T 0:12"}    | ${DAY_MS + 12_000}
    ${"2d 0:00"}     | ${2 * DAY_MS}
    ${"1 Tag 0:12"}  | ${DAY_MS + 12_000}
    ${"2 Tage 1:03"} | ${2 * DAY_MS + 63_000}
    ${"1 day 0:12"}  | ${DAY_MS + 12_000}
    ${"1 T"}         | ${DAY_MS}
    ${"0"}           | ${0}
    ${"60"}          | ${60_000}
  `("reads $typed, also with whole days in front", ({ typed, durationMs }) => {
    expect(parseTypedOffsetDurationMs(typed)).toBe(durationMs);
  });

  it.each`
    typed
    ${""}
    ${"1:75"}
    ${"1:5"}
    ${"bald"}
    ${"-1:03"}
    ${"5 min"}
    ${"T 0:12"}
  `("reads nothing from “$typed”, which is no offset", ({ typed }) => {
    expect(parseTypedOffsetDurationMs(typed)).toBeNull();
  });

  it("reads back what it writes, days and all", () => {
    for (const locale of ["de", "en"]) {
      expect(parseTypedOffsetDurationMs(formatOffsetDigits(1000 * DAY_MS + 12_000, locale))).toBe(
        1000 * DAY_MS + 12_000,
      );
    }
  });

  it("stores whole days as the correction of the clock's date, with the opposite sign, and the rest as the offset", () => {
    expect(splitTotalOffsetMs(DAY_MS + 12_000)).toEqual({ offsetMs: 12_000, dateShiftDays: -1 });
    expect(splitTotalOffsetMs(-(2 * DAY_MS + 5_000))).toEqual({ offsetMs: -5_000, dateShiftDays: 2 });
    expect(splitTotalOffsetMs(-63_000)).toEqual({ offsetMs: -63_000, dateShiftDays: 0 });
  });

  it("is written with its days named, in the language of the UI", () => {
    expect(formatOffsetDigits(DAY_MS + 12_000, "de")).toBe("1 Tag 0:12");
    expect(formatOffsetDigits(-(2 * DAY_MS + 12_000), "en")).toBe("2 days 0:12");
    expect(formatOffsetDigits(167_000, "de")).toBe("2:47");
  });

  it("counts the corrected days into how far a synced clock is off", () => {
    // Given
    const tripod = { ...view.devices.find((device) => device.id === "tripod")!, offsetMs: 12_000, dateShiftDays: -1 };

    // When
    const state = getDeviceClockState(tripod, view);

    // Then
    expect(state.offsetMs).toBe(DAY_MS + 12_000);
  });

  it("counts the corrected days into a suggested offset too", () => {
    // Given: the phone's clock stood a day ahead, which is corrected; the sound tracks suggest 0:12 more
    const phone = { ...view.devices.find((device) => device.id === "phone")!, dateShiftDays: -1 };

    // When
    const state = getDeviceClockState(phone, view);

    // Then
    expect(state).toMatchObject({ kind: "proposed", offsetMs: DAY_MS + 12_000 });
  });
});

describe("what the room remembers about the work area", () => {
  it("folds the work area and unfolds it again", () => {
    // Given
    const state: TimelineState = {
      rememberedAxisView: null,
      isWorkAreaCollapsed: false,
      listenedProposalId: null,
      anchoredDeviceId: null,
    };

    // When
    step(state, { type: "toggleWorkArea" });

    // Then
    expect(state.isWorkAreaCollapsed).toBe(true);
    step(state, { type: "toggleWorkArea" });
    expect(state.isWorkAreaCollapsed).toBe(false);
  });
});

describe("table of clocks", () => {
  beforeEach(() => setLocale("de"));
  afterEach(() => {
    closeApps();
    resetRoomStores();
  });
  const getClockRow = (deviceLabel: string) =>
    [...document.querySelectorAll<HTMLElement>("main tbody tr")].find((row) =>
      row.querySelector("th")!.textContent.includes(deviceLabel),
    )!;
  const getButton = (within: Element, text: string) =>
    [...within.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent.includes(text))!;

  it("lists every device with a clock, the reference first, and says how each clock stands", async () => {
    // When
    await openApp(ROOM, PROJECT, { getSession: async () => view });

    // Then
    const rowTexts = [...document.querySelectorAll("main tbody tr")].map((row) => row.textContent);
    expect(rowTexts).toHaveLength(view.devices.length);
    expect(rowTexts[0]).toContain("Rekorder–ReferenzuhrAlle anderen Uhren werden an ihr gemessen.");
    expect(getClockRow("Kamera Stativ").textContent).toContain("geht 2:47 vor");
    expect(getClockRow("Kamera Stativ").textContent).toContain("A-01 = V-01 bei 10:08:10");
    expect(getClockRow("Handy Testperson A").textContent).toContain("Vorschlag: 0:12 vor");
    expect(getClockRow("Fotos Gehege").textContent).toContain("nicht abgeglichenKein Ton, also kein Vorschlag");
    expect(document.querySelector('main [role="radiogroup"][aria-label="Aufgabe"]')!.textContent).toContain("Uhren2");
  });

  it("takes a clock as right with “Uhr stimmt”", async () => {
    // Given
    const setDeviceOffset = vi.fn(async () => view);
    await openApp(ROOM, PROJECT, { getSession: async () => view, setDeviceOffset });

    // When
    await click(getButton(getClockRow("Fotos Gehege"), "Uhr stimmt"));

    // Then
    expect(setDeviceOffset).toHaveBeenCalledWith("camera", 0);
  });

  it("keeps an offset typed by hand with its direction, and its whole days as the date's correction", async () => {
    // Given
    const setDeviceOffset = vi.fn(async () => view);
    await openApp(ROOM, PROJECT, { getSession: async () => view, setDeviceOffset });
    await click(getButton(getClockRow("Fotos Gehege"), "Abweichung von Hand eintragen"));
    const offsetInput = getClockRow("Fotos Gehege").querySelector("input")!;

    // When
    await type(offsetInput, "1 T 103");
    await click(getClockRow("Fotos Gehege").querySelectorAll('input[type="radio"]')[1]);
    expect(getClockRow("Fotos Gehege").textContent).toContain("rücken dann 1 Tag 1:03 später.");
    await fire(offsetInput, new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));

    // Then
    expect(setDeviceOffset).toHaveBeenCalledWith("camera", -63_000, 1);
    expect(getClockRow("Fotos Gehege").querySelector("input")).toBeNull();
    // And: the focus goes back to the row's menu, from where typing began
    expect(document.activeElement).toBe(getClockRow("Fotos Gehege").querySelector('button[aria-haspopup="menu"]'));
  });

  it("opens with the whole offset, days and all, and takes both away when the field is emptied", async () => {
    // Given: a clock typed as one day and 1:03 behind
    const camera = { ...view.devices.find((device) => device.id === "camera")!, offsetMs: -63_000, dateShiftDays: 1 };
    const cameraView = { ...view, devices: view.devices.map((device) => (device.id === "camera" ? camera : device)) };
    const setDeviceOffset = vi.fn(async () => cameraView);
    await openApp(ROOM, PROJECT, { getSession: async () => cameraView, setDeviceOffset });
    expect(getClockRow("Fotos Gehege").textContent).toContain("geht 1 Tag 1:03 nach");

    // When
    await click(getButton(getClockRow("Fotos Gehege"), "Abweichung von Hand ändern"));
    const offsetInput = getClockRow("Fotos Gehege").querySelector("input")!;

    // Then
    expect(offsetInput.value).toBe("1 Tag 1:03");
    expect(
      getClockRow("Fotos Gehege").querySelector<HTMLInputElement>('input[type="radio"]:checked')!.parentElement!
        .textContent,
    ).toBe("geht nach");

    // When
    await type(offsetInput, "");
    expect(getClockRow("Fotos Gehege").textContent).toContain("Korrektur des Datums entfallen");
    await fire(offsetInput, new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));

    // Then
    expect(setDeviceOffset).toHaveBeenCalledWith("camera", null, 0);
  });

  it("gives typing up with Esc and keeps nothing that is no offset", async () => {
    // Given
    const setDeviceOffset = vi.fn(async () => view);
    await openApp(ROOM, PROJECT, { getSession: async () => view, setDeviceOffset });
    await click(getButton(getClockRow("Fotos Gehege"), "Abweichung von Hand eintragen"));
    const offsetInput = getClockRow("Fotos Gehege").querySelector("input")!;

    // When
    await type(offsetInput, "bald");
    await fire(offsetInput, new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));

    // Then
    expect(offsetInput.getAttribute("aria-invalid")).toBe("true");
    expect(getButton(getClockRow("Fotos Gehege"), "Festhalten").disabled).toBe(true);
    await fire(offsetInput, new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(getClockRow("Fotos Gehege").querySelector("input")).toBeNull();
    expect(setDeviceOffset).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(getClockRow("Fotos Gehege").querySelector('button[aria-haspopup="menu"]'));
  });

  it("makes another device the reference clock from its menu, and offers no typing where anchors give the offset", async () => {
    // Given
    const setReference = vi.fn(async () => view);
    await openApp(ROOM, PROJECT, { getSession: async () => view, setReference });
    const tripodRow = getClockRow("Kamera Stativ");

    // When
    await click(getButton(tripodRow, "Als Referenzuhr nehmen"));

    // Then
    expect(setReference).toHaveBeenCalledWith("tripod");
    expect(getButton(tripodRow, "Abweichung von Hand ändern").disabled).toBe(true);
    expect(getClockRow("Rekorder").querySelector("button")).toBeNull();
  });

  it("folds to its head and says so on the button", async () => {
    // Given
    await openApp(ROOM, PROJECT, { getSession: async () => view });
    const collapseButton = document.querySelector<HTMLElement>("main button[aria-controls]")!;

    // When
    await click(collapseButton);

    // Then
    expect(collapseButton.getAttribute("aria-expanded")).toBe("false");
    expect(document.getElementById(collapseButton.getAttribute("aria-controls")!)!.hidden).toBe(true);
  });
});
