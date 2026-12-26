// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, the task panel (`apps/desktop/src/renderer/rooms/timeline`): reading an offset typed by hand,
 * dividing it into days and rest, and the table of clocks as the user meets it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { toMilliseconds } from "@feldspur/core/time";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../src/renderer/gallery/fixtures.ts";
import { getViewWithNothingToDecide } from "../src/renderer/gallery/timeline-views.ts";
import { formatDurationDigitsWithDays, setLocale } from "../src/renderer/i18n/index.ts";
import { getDeviceClockState, resetRoomStores } from "../src/renderer/platform/index.ts";
import {
  parseTypedOffsetDurationMs,
  splitAheadOfReferenceMs,
} from "../src/renderer/rooms/timeline/deviceClockOffset.ts";
import { applyTimelineEvent, type TimelineState } from "../src/renderer/rooms/timeline/store.ts";
import buttonStyles from "../src/renderer/ui/Button.module.css";
import { click, closeApps, fire, openApp, type } from "./shell-app.tsx";

const sessionView = SESSION_VIEW;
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
      expect(parseTypedOffsetDurationMs(formatDurationDigitsWithDays(1000 * DAY_MS + 12_000, locale))).toBe(
        1000 * DAY_MS + 12_000,
      );
    }
  });

  it("stores whole days as the correction of the clock's date, with the opposite sign, and the rest as the offset", () => {
    expect(splitAheadOfReferenceMs(DAY_MS + 12_000)).toEqual({ offsetMs: 12_000, dateShiftDays: -1 });
    expect(splitAheadOfReferenceMs(-(2 * DAY_MS + 5_000))).toEqual({ offsetMs: -5_000, dateShiftDays: 2 });
    expect(splitAheadOfReferenceMs(-63_000)).toEqual({ offsetMs: -63_000, dateShiftDays: 0 });
  });

  it("is written with its days named, in the language of the UI", () => {
    expect(formatDurationDigitsWithDays(DAY_MS + 12_000, "de")).toBe("1 Tag 0:12");
    expect(formatDurationDigitsWithDays(-(2 * DAY_MS + 12_000), "en")).toBe("2 days 0:12");
    expect(formatDurationDigitsWithDays(167_000, "de")).toBe("2:47");
  });

  it("counts the corrected days into how far a synced clock is off", () => {
    // Given
    const tripod = {
      ...sessionView.devices.find((device) => device.id === "tripod")!,
      offsetMs: 12_000,
      dateShiftDays: -1,
    };

    // When
    const deviceClockState = getDeviceClockState(tripod, sessionView);

    // Then
    expect(deviceClockState.aheadOfReferenceMs).toBe(DAY_MS + 12_000);
  });

  it("counts the corrected days into a suggested offset too", () => {
    // Given: the phone's clock stood a day ahead, which is corrected; the sound tracks suggest 0:12 more
    const phone = { ...sessionView.devices.find((device) => device.id === "phone")!, dateShiftDays: -1 };

    // When
    const deviceClockState = getDeviceClockState(phone, sessionView);

    // Then
    expect(deviceClockState).toMatchObject({ kind: "proposed", aheadOfReferenceMs: DAY_MS + 12_000 });
  });
});

describe("what the room remembers about the task panel", () => {
  it("folds the task panel and unfolds it again", () => {
    // Given
    const state: TimelineState = {
      rememberedViewport: null,
      lastOpenTaskId: "clocks",
      isTaskPanelCollapsed: false,
      taskPanelFlow: null,
      pendingAnchor: null,
      anchorFlowPlayedFileId: null,
      justSyncedDeviceIds: [],
    };

    // When
    applyTimelineEvent(state, { type: "toggleTaskPanel" });

    // Then
    expect(state.isTaskPanelCollapsed).toBe(true);
    applyTimelineEvent(state, { type: "toggleTaskPanel" });
    expect(state.isTaskPanelCollapsed).toBe(false);
  });
});

describe("table of clocks", () => {
  beforeEach(() => setLocale("de"));
  afterEach(() => {
    closeApps();
    resetRoomStores();
  });
  const getDeviceClockRow = (deviceLabel: string) =>
    [...document.querySelectorAll<HTMLElement>("main tbody tr")].find((row) =>
      row.querySelector("th")!.textContent.includes(deviceLabel),
    )!;
  const getButton = (within: Element, text: string) =>
    [...within.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent.includes(text))!;
  const getMenuItemTexts = (within: Element) =>
    [...within.querySelectorAll('[role="menuitem"]')].map((menuItem) => menuItem.textContent);
  const getMenuItem = (within: Element, text: string) =>
    [...within.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((menuItem) => menuItem.textContent === text)!;

  it("lists every device with a clock, the reference first, and says how each clock stands", async () => {
    // When
    await openApp(ROOM, PROJECT, { getSession: async () => sessionView });

    // Then
    const rowTexts = [...document.querySelectorAll("main tbody tr")].map((row) => row.textContent);
    expect(rowTexts).toHaveLength(sessionView.devices.length);
    expect(rowTexts[0]).toContain(
      "Rekorder–keine, das ist die ReferenzuhrReferenzuhrAlle anderen Uhren werden an ihr gemessen.",
    );
    expect(getDeviceClockRow("Kamera Stativ").textContent).toContain("geht 2:47 vor");
    expect(getDeviceClockRow("Kamera Stativ").textContent).toContain("A-01 = V-01 bei 10:08:10");
    expect(getDeviceClockRow("Handy Testperson A").textContent).toContain("Vorschlag: 0:12 vor");
    expect(getDeviceClockRow("Fotos Gehege").textContent).toContain("nicht abgeglichenKein Ton, also kein Vorschlag");
    expect(document.querySelector('main nav[aria-label="Aufgabe"]')!.textContent).toContain("Uhren2");
  });

  it("names in a row only the anchors that set its clock, not one that measures another device against its file", async () => {
    // Given: the photos' clock is set by an anchor to the same moment in the tripod's video V-01
    const camera = { ...sessionView.devices.find((device) => device.id === "camera")!, offsetMs: -63_000 };
    const withPhotosAnchored: typeof sessionView = {
      ...sessionView,
      devices: sessionView.devices.map((device) => (device.id === "camera" ? camera : device)),
      anchors: [
        ...sessionView.anchors,
        {
          ...sessionView.anchors[0]!,
          id: "anchor-photos",
          a: { sourceId: "v1", atMediaMs: 757_000 },
          b: { sourceId: "f9", atMediaMs: 0 },
        },
      ],
    };
    const tripod = withPhotosAnchored.devices.find((device) => device.id === "tripod")!;

    // When
    await openApp(ROOM, PROJECT, { getSession: async () => withPhotosAnchored });

    // Then
    expect(getDeviceClockState(tripod, withPhotosAnchored).anchorCount).toBe(1);
    expect(getDeviceClockState(camera, withPhotosAnchored).anchorCount).toBe(1);
    expect(getDeviceClockRow("Kamera Stativ").textContent).not.toContain("F-009");
    expect(getDeviceClockRow("Fotos Gehege").textContent).toContain("V-01 = F-009 bei");
  });

  it("takes a clock as right with “Uhr stimmt”", async () => {
    // Given
    const setDeviceOffset = vi.fn(async () => sessionView);
    await openApp(ROOM, PROJECT, { getSession: async () => sessionView, setDeviceOffset });

    // When
    await click(getButton(getDeviceClockRow("Fotos Gehege"), "Uhr stimmt"));

    // Then
    expect(setDeviceOffset).toHaveBeenCalledWith("camera", 0);
  });

  it("keeps an offset typed by hand with its direction, and its whole days as the date's correction", async () => {
    // Given
    const setDeviceOffset = vi.fn(async () => sessionView);
    await openApp(ROOM, PROJECT, { getSession: async () => sessionView, setDeviceOffset });
    await click(getButton(getDeviceClockRow("Fotos Gehege"), "Abweichung von Hand eintragen"));
    const offsetInput = getDeviceClockRow("Fotos Gehege").querySelector("input")!;

    // When
    await type(offsetInput, "1 T 103");
    await click(getDeviceClockRow("Fotos Gehege").querySelectorAll('input[type="radio"]')[1]);
    expect(getDeviceClockRow("Fotos Gehege").textContent).toContain("rücken dann 1 Tag 1:03 später.");
    await fire(offsetInput, new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));

    // Then
    expect(setDeviceOffset).toHaveBeenCalledWith("camera", -63_000, 1);
    expect(getDeviceClockRow("Fotos Gehege").querySelector("input")).toBeNull();
    // And: the focus goes back to the row's menu, from where typing began
    expect(document.activeElement).toBe(
      getDeviceClockRow("Fotos Gehege").querySelector('button[aria-haspopup="menu"]'),
    );
  });

  it("opens with the whole offset, days and all, and takes both away when the field is emptied", async () => {
    // Given: a clock typed as one day and 1:03 behind
    const camera = {
      ...sessionView.devices.find((device) => device.id === "camera")!,
      offsetMs: -63_000,
      dateShiftDays: 1,
    };
    const cameraView = {
      ...sessionView,
      devices: sessionView.devices.map((device) => (device.id === "camera" ? camera : device)),
    };
    const setDeviceOffset = vi.fn(async () => cameraView);
    await openApp(ROOM, PROJECT, { getSession: async () => cameraView, setDeviceOffset });
    expect(getDeviceClockRow("Fotos Gehege").textContent).toContain("geht 1 Tag 1:03 nach");

    // When
    await click(getButton(getDeviceClockRow("Fotos Gehege"), "Abweichung von Hand ändern"));
    const offsetInput = getDeviceClockRow("Fotos Gehege").querySelector("input")!;

    // Then
    expect(offsetInput.value).toBe("1 Tag 1:03");
    expect(
      getDeviceClockRow("Fotos Gehege").querySelector<HTMLInputElement>('input[type="radio"]:checked')!.parentElement!
        .textContent,
    ).toBe("geht nach");

    // When
    await type(offsetInput, "");
    expect(getDeviceClockRow("Fotos Gehege").textContent).toContain("Korrektur des Datums entfallen");
    await fire(offsetInput, new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));

    // Then
    expect(setDeviceOffset).toHaveBeenCalledWith("camera", null, 0);
  });

  it("gives typing up with Esc and keeps nothing that is no offset", async () => {
    // Given
    const setDeviceOffset = vi.fn(async () => sessionView);
    await openApp(ROOM, PROJECT, { getSession: async () => sessionView, setDeviceOffset });
    await click(getButton(getDeviceClockRow("Fotos Gehege"), "Abweichung von Hand eintragen"));
    const offsetInput = getDeviceClockRow("Fotos Gehege").querySelector("input")!;

    // When
    await type(offsetInput, "bald");
    await fire(offsetInput, new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));

    // Then
    expect(offsetInput.getAttribute("aria-invalid")).toBe("true");
    expect(getButton(getDeviceClockRow("Fotos Gehege"), "Festhalten").disabled).toBe(true);
    await fire(offsetInput, new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(getDeviceClockRow("Fotos Gehege").querySelector("input")).toBeNull();
    expect(setDeviceOffset).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(
      getDeviceClockRow("Fotos Gehege").querySelector('button[aria-haspopup="menu"]'),
    );
  });

  it("makes another device the reference clock from its menu, and offers no typing where anchors give the offset", async () => {
    // Given
    const setAsReferenceClock = vi.fn(async () => sessionView);
    await openApp(ROOM, PROJECT, { getSession: async () => sessionView, setAsReferenceClock });
    const tripodRow = getDeviceClockRow("Kamera Stativ");

    // When
    await click(getButton(tripodRow, "Als Referenzuhr nehmen"));

    // Then
    expect(setAsReferenceClock).toHaveBeenCalledWith("tripod");
    expect(getButton(tripodRow, "Abweichung von Hand ändern").disabled).toBe(true);
    expect(getDeviceClockRow("Rekorder").querySelector("button")).toBeNull();
  });

  it("offers “Anker setzen…” and “Uhr stimmt” in the menu of a clock without a sync, for a narrow table that shows only the main button", async () => {
    // Given
    const setDeviceOffset = vi.fn(async () => sessionView);
    await openApp(ROOM, PROJECT, { getSession: async () => sessionView, setDeviceOffset });
    expect(getMenuItemTexts(getDeviceClockRow("Kamera Stativ"))).not.toContain("Uhr stimmt");

    // When
    await click(getMenuItem(getDeviceClockRow("Fotos Gehege"), "Uhr stimmt"));

    // Then
    expect(setDeviceOffset).toHaveBeenCalledExactlyOnceWith("camera", 0);

    // When
    await click(getMenuItem(getDeviceClockRow("Fotos Gehege"), "Anker setzen…"));

    // Then: setting the anchor takes the place of the table
    expect(document.querySelector("main tbody")).toBeNull();
    expect(document.querySelector("main")!.textContent).toContain("Anker für Fotos Gehege");
  });

  it.each`
    howByHand
    ${"taken as right"}
    ${"typed"}
  `("still offers an anchor for a clock whose offset was $howByHand, which then comes first", async ({ howByHand }) => {
    // Given: the photos' clock stands by hand
    const offsetMs = howByHand === "typed" ? 103_000 : 0;
    const clockByHand = {
      ...sessionView,
      devices: sessionView.devices.map((device) =>
        device.label === "Fotos Gehege" ? { ...device, offsetMs, offsetBasis: "manual" as const } : device,
      ),
      proposals: [],
    };
    await openApp(ROOM, PROJECT, { getSession: async () => clockByHand });

    // Then: its menu offers the anchor and says it replaces the offset by hand
    const anchorItem = [...getDeviceClockRow("Fotos Gehege").querySelectorAll('[role="menuitem"]')].find((menuItem) =>
      menuItem.textContent.startsWith("Anker setzen…"),
    )!;
    expect(anchorItem.textContent).toContain("ersetzt die Angabe von Hand");

    // When
    await click(anchorItem);

    // Then: setting the anchor takes the place of the table
    expect(document.querySelector("main")!.textContent).toContain("Anker für Fotos Gehege");
  });

  it("says once all three tasks are done that the timeline stands, and makes the way on the header's main button", async () => {
    // Given: every clock but the reference synced, and nothing left to decide
    const everyClockSynced = getViewWithNothingToDecide({
      ...sessionView,
      devices: sessionView.devices.map((device) =>
        device.offsetMs === null && !device.isReference
          ? { ...device, offsetMs: 0, offsetBasis: "manual" as const }
          : device,
      ),
      proposals: [],
    });
    const getOnwardButton = () =>
      [...document.querySelectorAll("header button")].find(
        (button) => button.textContent === "Weiter zur Transkription",
      )!;

    // When
    await openApp(ROOM, PROJECT, { getSession: async () => everyClockSynced });

    // Then: the summary stands in the place of the search, without the sentence above the table, and leaves the focus
    const taskPanel = document.querySelector('main section[aria-label="Arbeitsbereich"]')!;
    const summary = [...taskPanel.querySelectorAll("header p")].find((paragraph) =>
      paragraph.textContent.startsWith("Die Zeitachse steht."),
    )!;
    expect(summary.textContent).toBe(
      "Die Zeitachse steht. 3 Uhren abgeglichen, 0 Scanseiten eingeordnet, 5 Punkte entschieden.",
    );
    expect(taskPanel.textContent).not.toContain("Vorschläge aus den Tonspuren suchen");
    expect(taskPanel.textContent).not.toContain("Zuerst die Uhren.");
    expect(document.activeElement).not.toBe(summary);
    expect(getOnwardButton().classList.contains(buttonStyles.primary!)).toBe(true);
  });

  it("keeps the way on a plain button while a clock waits", async () => {
    // When
    await openApp(ROOM, PROJECT, { getSession: async () => sessionView });

    // Then
    const onwardButton = [...document.querySelectorAll("header button")].find(
      (button) => button.textContent === "Weiter zur Transkription",
    )!;
    expect(onwardButton.classList.contains(buttonStyles.primary!)).toBe(false);
    expect(document.querySelector("main")!.textContent).toContain("Zuerst die Uhren.");
  });

  it("folds to its head and says so on the button", async () => {
    // Given
    await openApp(ROOM, PROJECT, { getSession: async () => sessionView });
    const collapseButton = document.querySelector<HTMLElement>("main button[aria-controls]")!;

    // When
    await click(collapseButton);

    // Then
    expect(collapseButton.getAttribute("aria-expanded")).toBe("false");
    expect(document.getElementById(collapseButton.getAttribute("aria-controls")!)!.hidden).toBe(true);
  });
});
