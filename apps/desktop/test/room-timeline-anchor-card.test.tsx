// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, set anchors on the time axis (`apps/desktop/src/renderer/rooms/timeline`): where their marks
 * lie, what the card of an anchor says, and deleting an anchor from it.
 */
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { AnchorRow, SessionView } from "../src/shared/api.ts";
import { PROJECT, SESSION_ID, VIEW } from "../src/renderer/gallery/fixtures.ts";
import { resetRoomStores } from "../src/renderer/platform/index.ts";
import {
  findAnchoredDevice,
  findAnchorPlainDateTimeMs,
  findDeviceAnchor,
} from "../src/renderer/rooms/timeline/anchors.ts";
import { getAxisFraction, getAxisRange } from "../src/renderer/rooms/timeline/axis.ts";
import { getTracks } from "../src/renderer/rooms/timeline/tracks.ts";
import { showsUndoMessage } from "../src/renderer/shell/history.ts";
import { click, closeApps, openApp, press } from "./shell-app.tsx";

const ROOM = `/session/${SESSION_ID}/timeline`;
/** Ties the recorder's A-01 (6:10 in) to the start of the tripod camera's V-01. */
const ANCHOR = VIEW.anchors[0]!;
const RECORDING = VIEW.rows.find((row) => row.id === ANCHOR.a.sourceId)!;
const RANGE = getAxisRange(VIEW)!;
const createAnchor = (more: Partial<AnchorRow>): AnchorRow => ({ ...ANCHOR, ...more });
const getTrackOfDevice = (view: SessionView, deviceId: string | null) =>
  getTracks(view, RANGE).find((track) => (track.device?.id ?? null) === deviceId)!;

describe("the ends of set anchors on the tracks", () => {
  it("puts one end on the track of each of the anchor's two files, at the anchor's moment", () => {
    // When
    const upperEnd = getTrackOfDevice(VIEW, RECORDING.deviceId).anchorEnds[0]!;
    const lowerEnd = getTrackOfDevice(VIEW, "tripod").anchorEnds[0]!;

    // Then
    const momentAxisFraction = getAxisFraction(RANGE, RECORDING.startPlainDateTimeMs! + ANCHOR.a.atMediaMs);
    expect(upperEnd.axisFraction).toBeCloseTo(momentAxisFraction);
    expect(lowerEnd.axisFraction).toBeCloseTo(momentAxisFraction);
    expect(upperEnd.id).not.toBe(lowerEnd.id);
  });

  it("lets the lower end say how many tracks up the other one lies", () => {
    // Given: the phone's track is the third, the recorder's the first
    const phoneFile = VIEW.rows.find((row) => row.deviceId === "phone" && row.startPlainDateTimeMs !== null)!;
    const view = {
      ...VIEW,
      anchors: [createAnchor({ id: "far", b: { sourceId: phoneFile.id, atMediaMs: 0 } })],
    };

    // When
    const tracks = getTracks(view, RANGE);
    const upperEnd = tracks[0]!.anchorEnds[0]!;
    const lowerEnd = tracks.find((track) => track.device?.id === "phone")!.anchorEnds[0]!;

    // Then
    expect(upperEnd.trackCountUpToOtherEnd).toBe(0);
    expect(lowerEnd.trackCountUpToOtherEnd).toBe(tracks.findIndex((track) => track.device?.id === "phone"));
  });

  it("leaves out an end whose file has no position, and the line with it", () => {
    // Given
    const view = {
      ...VIEW,
      rows: VIEW.rows.map((row) =>
        row.id === ANCHOR.a.sourceId ? { ...row, startPlainDateTimeMs: null, endPlainDateTimeMs: null } : row,
      ),
    };

    // When
    const ends = getTracks(view, RANGE).flatMap((track) => track.anchorEnds);

    // Then
    expect(ends).toHaveLength(1);
    expect(ends[0]!.trackCountUpToOtherEnd).toBe(0);
  });
});

describe("what a set anchor says", () => {
  it("names the device that is not the reference clock as the one it sets", () => {
    expect(findAnchoredDevice(ANCHOR, VIEW)?.id).toBe("tripod");
    // The same anchor with its ends the other way round.
    expect(findAnchoredDevice(createAnchor({ a: ANCHOR.b, b: ANCHOR.a }), VIEW)?.id).toBe("tripod");
  });

  it("finds no device for a file that is gone from the session", () => {
    expect(findAnchoredDevice(createAnchor({ b: { sourceId: "gone", atMediaMs: 0 } }), VIEW)).toBeNull();
  });

  it("finds the anchor that sets a device's clock, and none for the reference clock", () => {
    expect(findDeviceAnchor(VIEW, "tripod")).toBe(ANCHOR);
    expect(findDeviceAnchor(VIEW, RECORDING.deviceId!)).toBeNull();
    expect(findDeviceAnchor(VIEW, "phone")).toBeNull();
  });

  it("takes the anchor's moment from the first file that has a position", () => {
    // Given
    const withoutFirstPosition = {
      rows: VIEW.rows.map((row) => (row.id === ANCHOR.a.sourceId ? { ...row, startPlainDateTimeMs: null } : row)),
    };
    const secondFile = VIEW.rows.find((row) => row.id === ANCHOR.b.sourceId)!;

    // Then
    expect(findAnchorPlainDateTimeMs(ANCHOR, VIEW)).toBe(RECORDING.startPlainDateTimeMs! + ANCHOR.a.atMediaMs);
    expect(findAnchorPlainDateTimeMs(ANCHOR, withoutFirstPosition)).toBe(
      secondFile.startPlainDateTimeMs! + ANCHOR.b.atMediaMs,
    );
    expect(findAnchorPlainDateTimeMs(ANCHOR, { rows: [] })).toBeNull();
  });

  it("announces the step “Anker entfernt” with a message that can undo it", () => {
    expect(showsUndoMessage("Anker entfernt: A-01 = V-01")).toBe(true);
  });
});

describe("the card of a set anchor", () => {
  afterEach(() => {
    closeApps();
    resetRoomStores();
  });

  const getRoom = () => document.querySelector("main")!;
  const getAnchorMarks = () => [...getRoom().querySelectorAll<HTMLElement>('button[aria-label^="Anker: "]')];
  const findAnchorCard = () =>
    [...getRoom().querySelectorAll<HTMLElement>('[role="dialog"]')].find((dialog) =>
      dialog.textContent.includes("Anker: A-01"),
    );
  const getButton = (within: Element, text: string) =>
    [...within.querySelectorAll("button")].find((button) => button.textContent === text);
  const getMenuItem = (text: string) =>
    [...getRoom().querySelectorAll('[role="menuitem"]')].find((item) => item.textContent.includes(text));
  const getDeviceClockRow = (deviceLabel: string) =>
    [...getRoom().querySelectorAll("tbody tr")].find((row) => row.textContent.includes(deviceLabel))!;

  it("marks both ends of an anchor on the axis, each a button named by what the anchor ties", async () => {
    // When
    await openApp(ROOM, PROJECT, { getSession: async () => VIEW });

    // Then
    const marks = getAnchorMarks();
    expect(marks).toHaveLength(2);
    expect(marks[0]!.getAttribute("aria-label")).toBe(`Anker: ${ANCHOR.description}`);
    expect(marks.map((mark) => mark.getAttribute("aria-expanded"))).toEqual(["false", "false"]);
    expect(findAnchorCard()).toBeUndefined();
  });

  it("opens the card from a mark and says what the anchor ties, when, how it was found and what follows", async () => {
    // Given
    const { history } = await openApp(ROOM, PROJECT, { getSession: async () => VIEW });

    // When
    await click(getAnchorMarks()[1]);

    // Then
    const card = findAnchorCard()!;
    expect(card.querySelector("h2")!.textContent).toBe("Anker: A-01 = V-01");
    expect(card.textContent).toContain("Derselbe Moment um 10:08:10, am Klatschen erkannt.");
    expect(card.textContent).toContain("Daraus folgt: Kamera Stativ geht 2:47 vor.");
    expect(getAnchorMarks().map((mark) => mark.getAttribute("aria-expanded"))).toEqual(["true", "true"]);
    expect(history.location.search).toContain(`anchor=${ANCHOR.id}`);
  });

  it.each`
    kind                   | sentence
    ${"audio-correlation"} | ${"über die Tonspur gefunden."}
    ${"manual"}            | ${"von Hand gezeigt."}
  `("says of an anchor of the kind $kind: $sentence", async ({ kind, sentence }) => {
    // Given
    const view = { ...VIEW, anchors: [createAnchor({ kind, note: "Tür fällt zu" })] };
    await openApp(ROOM, PROJECT, { getSession: async () => view });

    // When
    await click(getAnchorMarks()[0]);

    // Then
    expect(findAnchorCard()!.textContent).toContain(sentence);
    expect(findAnchorCard()!.textContent).toContain("Tür fällt zu");
  });

  it("leads to the card from the menu of the device's clock, only for a device an anchor sets", async () => {
    // Given
    await openApp(ROOM, PROJECT, { getSession: async () => VIEW });
    expect(getDeviceClockRow("Handy Testperson A").textContent).not.toContain("Anker ansehen oder löschen…");

    // When
    await click(getMenuItem("Anker ansehen oder löschen…"));

    // Then
    expect(findAnchorCard()).toBeDefined();
  });

  it("closes the card with its button and takes the anchor out of the address", async () => {
    // Given
    const { history } = await openApp(`${ROOM}?anchor=${ANCHOR.id}`, PROJECT, { getSession: async () => VIEW });
    expect(findAnchorCard()).toBeDefined();

    // When
    await click(findAnchorCard()!.querySelector("h2 ~ button"));

    // Then
    expect(findAnchorCard()).toBeUndefined();
    expect(history.location.search).not.toContain("anchor=");
  });

  it.each`
    way
    ${"button"}
    ${"key"}
  `("deletes the anchor by $way, closes the card and moves the focus back onto the axis", async ({ way }) => {
    // Given
    const withoutAnchor = {
      ...VIEW,
      anchors: [],
      devices: VIEW.devices.map((device) => (device.id === "tripod" ? { ...device, offsetMs: null } : device)),
    };
    const rejectAnchor = vi.fn(async () => withoutAnchor);
    const { history } = await openApp(ROOM, PROJECT, { getSession: async () => VIEW, rejectAnchor });
    await click(getAnchorMarks()[0]);

    // When
    if (way === "button") await click(getButton(findAnchorCard()!, "Anker löschen"));
    else await press({ key: "Delete" });

    // Then
    expect(rejectAnchor).toHaveBeenCalledExactlyOnceWith(ANCHOR.id);
    expect(findAnchorCard()).toBeUndefined();
    expect(getAnchorMarks()).toHaveLength(0);
    expect(history.location.search).not.toContain("anchor=");
    expect(document.activeElement?.hasAttribute("data-item-id")).toBe(true);
  });

  it("does not delete anything with the key while no card is open", async () => {
    // Given
    const rejectAnchor = vi.fn(async () => VIEW);
    await openApp(ROOM, PROJECT, { getSession: async () => VIEW, rejectAnchor });

    // When
    await press({ key: "Delete" });

    // Then
    expect(rejectAnchor).not.toHaveBeenCalled();
  });

  it("closes the card of an anchor that is gone from the session", async () => {
    // When
    const { history } = await openApp(`${ROOM}?anchor=gone`, PROJECT, { getSession: async () => VIEW });

    // Then
    expect(findAnchorCard()).toBeUndefined();
    expect(history.location.search).not.toContain("anchor=");
  });
});
