// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, the task panel (`apps/desktop/src/renderer/rooms/timeline`): reading an offset typed by hand,
 * dividing it into days and rest, and the table of clocks as the user meets it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { toMilliseconds } from "@feldspur/core/time";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../../../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { DIARY_VIEW } from "../../../../../../src/renderer/gallery/fixtures/timeline-diary-fixture.ts";
import {
  getViewWithEveryScanPageDone,
  getViewWithNothingToDecide,
} from "../../../../../../src/renderer/gallery/timeline/timeline-views.ts";
import {
  formatDurationDigits,
  formatDurationDigitsWithDays,
  isClockRight,
} from "../../../../../../src/renderer/i18n/format.ts";
import { setLocale } from "../../../../../../src/renderer/i18n/locale.ts";
import { resetRoomStores } from "../../../../../../src/renderer/platform/roomStore.ts";
import {
  parseTypedOffsetDurationMs,
  splitAheadOfReferenceMs,
} from "../../../../../../src/renderer/rooms/timeline/model/deviceClocks/deviceClockOffset.ts";
import { applyTimelineEvent, type TimelineState } from "../../../../../../src/renderer/rooms/timeline/store.ts";
import buttonStyles from "../../../../../../src/renderer/ui/buttons/Button.module.css";
import { click, closeApps, fire, openApp, type } from "../../../../shell/shell-app.tsx";
import { getDeviceClockState } from "../../../../../../src/renderer/model/deviceClock.ts";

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

  it.each`
    clockOffsetMs | fractionDigits | isRight
    ${0}          | ${0}           | ${true}
    ${-320}       | ${0}           | ${true}
    ${499}        | ${0}           | ${true}
    ${500}        | ${0}           | ${false}
    ${-500}       | ${0}           | ${false}
    ${-320}       | ${1}           | ${false}
    ${-40}        | ${1}           | ${true}
    ${DAY_MS}     | ${0}           | ${false}
  `(
    "calls a clock that is off by $clockOffsetMs ms right ($isRight) when shown with $fractionDigits decimals",
    ({ clockOffsetMs, fractionDigits, isRight }) => {
      expect(isClockRight(clockOffsetMs, fractionDigits)).toBe(isRight);
      // And: it agrees with the digits
      const digits = formatDurationDigits(clockOffsetMs, { fractionDigits, locale: "de" });
      expect(/^[0:,]+$/.test(digits)).toBe(isRight);
    },
  );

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
    // Given: the phone's clock was a day ahead, which is corrected; the sound tracks suggest 0:12 more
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
      onlyAudibleSourceId: null,
      freshDiaryEntryId: null,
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

    // Then: the task says so where it says else what it is about, and the head keeps its tools
    expect(getTaskSentence()).toBe("Die Zeitachse steht. 3 Uhren abgeglichen, 5 Punkte entschieden.");
    expect(getTaskPanel().querySelector("header")!.textContent).toContain("Vorschläge aus den Tonspuren suchen");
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

  it("says once every clock is synced what is still open in the other tasks, and leads there", async () => {
    // Given: every clock synced; the diary has open scan pages, and a contradiction and a file without a time wait
    const everyClockSynced = {
      ...DIARY_VIEW,
      devices: DIARY_VIEW.devices.map((device) =>
        device.isReference ? device : { ...device, offsetMs: 0, offsetBasis: "manual" as const },
      ),
      proposals: [],
    };

    // When
    const { history } = await openApp(ROOM, PROJECT, { getSession: async () => everyClockSynced });

    // Then
    expect(getTaskSentence()).toBe(
      "Die Uhren sind abgeglichen. Offen sind noch 3 Scanseiten im Tagebuch und 2 Punkte zu entscheiden.",
    );
    expect(getTaskPanel().textContent).not.toContain("Zuerst die Uhren.");

    // When
    await click([...getTaskPanel().querySelectorAll("p a")][1]);

    // Then: that task's sentence is shown in the same place
    expect(history.location.pathname).toBe(`/session/${SESSION_ID}/timeline/decisions`);
    expect(getTaskSentence()).toContain("Zuletzt, was nur du entscheiden kannst.");
  });

  it.each`
    taskId         | sentence
    ${"diary"}     | ${"Das Tagebuch ist eingeordnet. Offen sind noch 2 Uhren."}
    ${"decisions"} | ${"Alles ist entschieden. Offen sind noch 2 Uhren."}
  `("says in the task “$taskId” too that it is done while clocks still wait", async ({ taskId, sentence }) => {
    // Given
    const onlyClocksOpen = getViewWithNothingToDecide(getViewWithEveryScanPageDone(DIARY_VIEW));

    // When
    await openApp(`${ROOM}/${taskId}`, PROJECT, { getSession: async () => onlyClocksOpen });

    // Then
    expect(getTaskSentence()).toBe(sentence);
  });

  it("offers a suggestion beside an offset that is only an estimate, and none beside an anchor", async () => {
    // Given: “Uhr stimmt” for the phone, for which the search then found an offset
    const withPhoneOffset = (offsetBasis: "manual" | "anchor") => ({
      ...sessionView,
      devices: sessionView.devices.map((device) =>
        device.id === "phone" ? { ...device, offsetMs: 0, offsetBasis } : device,
      ),
    });
    const { host } = await openApp(ROOM, PROJECT, { getSession: async () => withPhoneOffset("manual") });
    const getPhoneRow = () =>
      [...document.querySelectorAll("main tbody tr")].find((row) => row.textContent.includes("Handy Testperson A"))!;

    // Then: the estimate stays in sight, the suggestion beside it can be accepted
    expect(getPhoneRow().textContent).toContain("geht richtig");
    expect(getPhoneRow().textContent).toContain("von Hand");
    expect(getPhoneRow().textContent).toContain("Vorschlag: 0:12 vor");
    expect([...getPhoneRow().querySelectorAll("button")].map((button) => button.textContent)).toContain("Übernehmen");

    // When: the clock is measured by an anchor
    host.remove();
    await openApp(ROOM, PROJECT, { getSession: async () => withPhoneOffset("anchor") });

    // Then
    expect(getPhoneRow().textContent).not.toContain("Vorschlag");
  });

  it("explains the clocks behind “Wie funktioniert das?” and ends with a tip for the next session", async () => {
    // Given
    await openApp(ROOM, PROJECT, { getSession: async () => sessionView });
    const helpLink = [...document.querySelectorAll("button")].find(
      (button) => button.textContent === "Wie funktioniert das?",
    )!;

    // Then: the examples for an anchor are sounds that occur in the field anyway, so nobody has to clap
    const help = document.getElementById(helpLink.getAttribute("commandfor")!)!;
    const paragraphs = [...help.querySelectorAll("p")].map((paragraph) => paragraph.textContent);
    expect(paragraphs[0]).toContain("etwa ein Satz oder eine Tür, die zufällt.");
    // And: the third paragraph says how to record so that the clocks are easy to sync
    expect(paragraphs[2]).toBe(
      "Tipp für den nächsten Einsatz: Lass jedes Gerät, sobald du es startest, kurz zusammen mit den anderen laufen und sag dabei Datum, Uhrzeit, Ort und Beteiligte an. Daran lassen sich die Uhren leicht abgleichen. Schreibt ein Gerät keine Uhrzeit mit, wiederhole das bei jeder Aufnahme.",
    );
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

/** The sentence of the task: the first thing below the head of the task panel, in every task and state. */
function getTaskSentence() {
  return getTaskPanel().querySelector("header ~ p, header + div > p:first-child")?.textContent;
}

function getTaskPanel() {
  return document.querySelector('main section[aria-label="Arbeitsbereich"]')!;
}
