// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, setting an anchor by hand (`apps/desktop/src/renderer/rooms/timeline`): which files and
 * recordings the two panes offer, what follows from two points, and the flow in the task panel.
 */
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { SessionView } from "../src/shared/api.ts";
import { PROJECT, SESSION_ID, VIEW } from "../src/renderer/gallery/fixtures.ts";
import { resetRoomStores } from "../src/renderer/platform/index.ts";
import {
  findDeviceClockFiles,
  findLikelyReferencePoint,
  findReferenceRecordings,
  getAnchorOffsetMs,
  toAnchorInput,
  toMediaPosition,
} from "../src/renderer/rooms/timeline/anchorPoints.ts";
import { click, closeApps, getToasts, openApp, settleAfter, type } from "./shell-app.tsx";

const ROOM = `/session/${SESSION_ID}/timeline`;
const getRow = (id: string) => VIEW.rows.find((row) => row.id === id)!;
const PHOTO = getRow("f9");
const TRIPOD_VIDEO = getRow("v1");
const RECORDER_AUDIO = getRow("a1");

/** The session after an anchor tied the camera's photo to the tripod's video. */
const AFTER_ANCHOR: SessionView = {
  ...VIEW,
  devices: VIEW.devices.map((device) =>
    device.id === "camera" ? { ...device, offsetMs: 694_000, offsetBasis: "anchor" } : device,
  ),
  allDevices: VIEW.allDevices.map((device) =>
    device.id === "camera" ? { ...device, offsetMs: 694_000, offsetBasis: "anchor" } : device,
  ),
  anchors: [
    ...VIEW.anchors,
    {
      ...VIEW.anchors[0]!,
      id: "by-hand",
      kind: "manual",
      a: { sourceId: "v1", atMediaMs: 0 },
      b: { sourceId: "f9", atMediaMs: 0 },
    },
  ],
};

describe("points of an anchor set by hand", () => {
  it("offers the device's files that lie on the axis, in the order of the axis", () => {
    expect(findDeviceClockFiles(VIEW, "camera").map((source) => source.label)).toEqual([
      "F-009",
      "F-010",
      "F-011",
      "F-012",
      "F-013",
      "F-015",
      "F-016",
      "F-017",
    ]);
  });

  it("offers only recordings of other devices whose clock is known", () => {
    // The phone's clock is not synced; the tripod's is, the recorder is the reference.
    expect(findReferenceRecordings(VIEW, "camera").map((source) => source.label)).toEqual([
      "A-01",
      "V-01",
      "V-02",
      "V-04",
      "V-05",
      "A-02",
    ]);
    expect(findReferenceRecordings(VIEW, "tripod").map((source) => source.label)).toEqual(["A-01", "A-02"]);
  });

  it("starts the search in the recording that ran when the device's clock says the photo was taken", () => {
    // When
    const referencePoint = findLikelyReferencePoint({ source: PHOTO, atMediaMs: 0 }, [TRIPOD_VIDEO, RECORDER_AUDIO]);

    // Then: 10:19:44 on the camera is 11:34 into the video that started at 10:08:10
    expect(referencePoint).toEqual({ source: TRIPOD_VIDEO, atMediaMs: 694_000 });
    expect(findLikelyReferencePoint({ source: PHOTO, atMediaMs: 0 }, [])).toBeNull();
  });

  it.each`
    atMediaMs  | anchorOffsetMs
    ${694_000} | ${0}
    ${0}       | ${694_000}
    ${757_000} | ${-63_000}
  `("reads an offset of $anchorOffsetMs ms from the moment $atMediaMs ms into the video", (example) => {
    const referencePoint = { source: TRIPOD_VIDEO, atMediaMs: example.atMediaMs };
    expect(getAnchorOffsetMs({ source: PHOTO, atMediaMs: 0 }, referencePoint)).toBe(example.anchorOffsetMs);
  });

  it("takes the correction of a clock that is already synced out of what the clock showed", () => {
    // Given: the tripod's video lies 2:47 earlier than its clock said
    const deviceClockPoint = { source: TRIPOD_VIDEO, atMediaMs: 0 };
    const referencePoint = {
      source: RECORDER_AUDIO,
      atMediaMs: TRIPOD_VIDEO.startPlainDateTimeMs! - RECORDER_AUDIO.startPlainDateTimeMs!,
    };

    // Then: the same moment gives the offset the clock already has
    expect(getAnchorOffsetMs(deviceClockPoint, referencePoint)).toBe(167_000);
  });

  it("hands points to the main process as seconds with a decimal point, the known recording first", () => {
    expect(toMediaPosition(320_000)).toBe("320.000");
    expect(toMediaPosition(40)).toBe("0.040");
    expect(
      toAnchorInput(
        { source: PHOTO, atMediaMs: 0 },
        { source: TRIPOD_VIDEO, atMediaMs: 757_040 },
        "fiveSeconds",
        " Kiste ",
      ),
    ).toEqual({
      aSourceId: "v1",
      aAt: "757.040",
      bSourceId: "f9",
      bAt: "0.000",
      precision: "exact",
      uncertaintyMs: 5000,
      note: " Kiste ",
    });
  });
});

describe("“Anker setzen” in the task panel", () => {
  afterEach(() => {
    closeApps();
    resetRoomStores();
  });

  const getRoom = () => document.querySelector("main")!;
  const getTaskPanel = () => getRoom().querySelector('section[aria-label="Arbeitsbereich"]')!;
  const getClockRow = (deviceLabel: string) =>
    [...getRoom().querySelectorAll("tbody tr")].find((row) => row.textContent.includes(deviceLabel))!;
  const getButton = (within: Element, text: string) =>
    [...within.querySelectorAll("button")].find((button) => button.textContent === text);
  const openAnchorFlow = async (calls: Parameters<typeof openApp>[2] = {}) => {
    await openApp(ROOM, PROJECT, { getSession: async () => VIEW, ...calls });
    await click(getButton(getClockRow("Fotos Gehege"), "Anker setzen"));
  };

  it("offers the anchor next to “Uhr stimmt” for a clock without a sync", async () => {
    // When
    await openApp(ROOM, PROJECT, { getSession: async () => VIEW });

    // Then
    const row = getClockRow("Fotos Gehege");
    expect(getButton(row, "Anker setzen")).toBeDefined();
    expect(getButton(row, "Uhr stimmt")).toBeDefined();
    expect(getButton(getClockRow("Handy Testperson A"), "Anker setzen")).toBeUndefined();
  });

  it("makes the anchor the way on once the search found nothing for a device", async () => {
    // Given: all audio tracks were compared, no suggestion for the phone
    const view: SessionView = {
      ...VIEW,
      rows: VIEW.rows.map((row) => ({ ...row, hasAudioAnalysis: row.kind === "audio" || row.kind === "video" })),
      proposals: [],
    };

    // When
    await openApp(ROOM, PROJECT, { getSession: async () => view });

    // Then
    const row = getClockRow("Handy Testperson A");
    expect(row.getAttribute("aria-current")).toBe("true");
    expect(getButton(row, "Anker setzen")).toBeDefined();
    expect(getButton(row, "Uhr stimmt")).toBeUndefined();
  });

  it("shows the two points side by side in the place of the task, with the title in focus", async () => {
    // When
    await openAnchorFlow();

    // Then
    const taskPanel = getTaskPanel();
    const headings = [...taskPanel.querySelectorAll("h2, h3")].map((heading) => heading.textContent);
    expect(headings).toEqual([
      "Anker für Fotos Gehege",
      // the explanation behind “Wie funktioniert das?”
      "So gleichst du die Uhren ab",
      "1Eine Stelle in Fotos Gehege",
      "2Derselbe Moment mit bekannter Uhrzeit",
    ]);
    expect(document.activeElement?.textContent).toBe("Anker für Fotos Gehege");
    expect(taskPanel.querySelector("table")).toBeNull();
    expect(taskPanel.textContent).toContain("Das Foto sagt10:19:44");
    // The recorder ran at that time: the search starts there, where the two clocks agree.
    expect(taskPanel.querySelector("select")!.value).toBe("a1");
    // And: nothing follows before the moment was shown there, and no anchor can be set
    expect(taskPanel.querySelector('[role="status"]')!.textContent).toBe(
      "Zeig erst denselben Moment in Schritt 2. Dann steht hier, wie weit die Uhr abweicht.",
    );
    expect(getButton(taskPanel, "Anker setzen")!.getAttribute("aria-disabled")).toBe("true");
  });

  it("says what follows from the two points as they change", async () => {
    // Given
    await openAnchorFlow();

    // When: the same moment is the start of the tripod's video, at 10:08:10
    await type(getTaskPanel().querySelector("select")!, "v1");

    // Then
    const taskPanel = getTaskPanel();
    expect(taskPanel.textContent).toContain("Der Moment war um10:08:10");
    expect(taskPanel.querySelector('[role="status"]')!.textContent).toBe(
      "Fotos Gehege geht 11:34 vor.8 Dateien rücken 11:34 Min. früher.",
    );
  });

  it("says in the same live region how far the clock runs behind as the slider moves the moment", async () => {
    // Given: the search starts in the recorder at the moment the camera's clock names for the photo
    await openAnchorFlow();
    const status = getTaskPanel().querySelector('[role="status"]')!;
    const slider = getTaskPanel().querySelector<HTMLInputElement>('input[type="range"][aria-label="Stelle in A-01"]')!;
    const photoAtMediaMs = PHOTO.startPlainDateTimeMs! - PHOTO.correctionMs - RECORDER_AUDIO.startPlainDateTimeMs!;

    // When: the same moment lies 1:03 later in the recorder
    await type(slider, String(photoAtMediaMs + 63_000));

    // Then
    expect(getTaskPanel().querySelector('[role="status"]')).toBe(status);
    expect(status.textContent).toBe("Fotos Gehege geht 1:03 nach.8 Dateien rücken 1:03 Min. später.");
  });

  it("names no offset below half a second", async () => {
    // Given
    await openAnchorFlow();

    // When: one small step on in the recorder
    await click(getTaskPanel().querySelector('button[aria-label="Ein Stück vor"]'));

    // Then
    expect(getTaskPanel().querySelector('[role="status"]')!.textContent).toBe("Fotos Gehege geht richtig.");
  });

  it("says why no anchor can be set for a device without a file on the axis", async () => {
    // Given: none of the camera's files carries a time of its clock
    const view: SessionView = {
      ...VIEW,
      rows: VIEW.rows.map((row) => (row.deviceId === "camera" ? { ...row, hasDeviceClock: false } : row)),
    };

    // When
    await openAnchorFlow({ getSession: async () => view });

    // Then
    expect(getTaskPanel().textContent).toContain("Ohne eine solche Datei lässt sich kein Anker setzen.");
    expect(getTaskPanel().querySelector('[role="status"]')).toBeNull();
    expect(getButton(getTaskPanel(), "Uhren")).toBeDefined();
  });

  it("lets the anchor rest while no recording has a known time", async () => {
    // Given: no clock is the reference or synced yet
    const addAnchor = vi.fn(async () => AFTER_ANCHOR);
    const view: SessionView = {
      ...VIEW,
      devices: VIEW.devices.map((device) => ({ ...device, isReference: false, offsetMs: null })),
    };
    await openAnchorFlow({ getSession: async () => view, addAnchor });

    // When
    const setButton = getButton(getTaskPanel(), "Anker setzen")!;
    await click(setButton);

    // Then
    expect(getTaskPanel().textContent).toContain("Noch hat keine Aufnahme eine abgeglichene Uhr.");
    expect(setButton.getAttribute("aria-disabled")).toBe("true");
    expect(getTaskPanel().querySelector('[role="status"]')!.textContent).not.toContain("geht");
    expect(addAnchor).not.toHaveBeenCalled();
  });

  it("chooses another file of the device from the strip", async () => {
    // Given
    await openAnchorFlow();
    const strip = getTaskPanel().querySelector('[role="group"][aria-label="Dateien von Fotos Gehege"]')!;

    // When
    await click(strip.querySelector('button[aria-label^="F-010"]'));

    // Then
    expect(strip.querySelector('button[aria-pressed="true"]')!.getAttribute("aria-label")).toContain("F-010");
    expect(getTaskPanel().textContent).toContain("Das Foto sagt10:40:30");
  });

  it("sets the anchor, goes back to the table and says so in the row", async () => {
    // Given
    const addAnchor = vi.fn(async () => AFTER_ANCHOR);
    await openAnchorFlow({ addAnchor });
    await type(getTaskPanel().querySelector("select")!, "v1");
    await type(getTaskPanel().querySelector<HTMLInputElement>('input[type="text"], input:not([type])')!, "Kiste");

    // When
    await click(getButton(getTaskPanel(), "Anker setzen"));

    // Then
    expect(addAnchor).toHaveBeenCalledExactlyOnceWith({
      aSourceId: "v1",
      aAt: "0.000",
      bSourceId: "f9",
      bAt: "0.000",
      precision: "exact",
      uncertaintyMs: 1000,
      note: "Kiste",
    });
    const row = getClockRow("Fotos Gehege");
    expect(row.textContent).toContain("geht 11:34 vor");
    expect(row.textContent).toContain("eben gesetzt");
    expect(row.getAttribute("aria-current")).toBe("true");
    expect(row.contains(document.activeElement)).toBe(true);
  });

  it("leaves without an anchor by “Abbrechen” and by “Uhren”", async () => {
    // Given
    const addAnchor = vi.fn(async () => AFTER_ANCHOR);
    await openAnchorFlow({ addAnchor });

    // When
    await click(getButton(getTaskPanel(), "Abbrechen"));

    // Then
    expect(getTaskPanel().querySelector("table")).not.toBeNull();
    expect(getClockRow("Fotos Gehege").contains(document.activeElement)).toBe(true);

    // When
    await click(getButton(getClockRow("Fotos Gehege"), "Anker setzen"));
    await click(getButton(getTaskPanel(), "Uhren"));

    // Then
    expect(getTaskPanel().querySelector("table")).not.toBeNull();
    expect(getClockRow("Fotos Gehege").contains(document.activeElement)).toBe(true);
    expect(addAnchor).not.toHaveBeenCalled();
  });

  it("stays in the flow and says what went wrong when the anchor cannot be set", async () => {
    // Given
    await openAnchorFlow({ addAnchor: async () => Promise.reject(new Error("kaputt")) });
    await type(getTaskPanel().querySelector("select")!, "v1");

    // When
    await click(getButton(getTaskPanel(), "Anker setzen"));

    // Then
    expect(getTaskPanel().querySelector("table")).toBeNull();
    expect(getToasts()).toHaveLength(1);
  });

  it("forgets the flow as the room is left", async () => {
    // Given
    const { history } = await openApp(ROOM, PROJECT, { getSession: async () => VIEW });
    await click(getButton(getClockRow("Fotos Gehege"), "Anker setzen"));

    // When
    await settleAfter(() => history.push(`/session/${SESSION_ID}/material`));
    await settleAfter(() => history.push(ROOM));

    // Then
    expect(getTaskPanel().querySelector("table")).not.toBeNull();
  });
});
