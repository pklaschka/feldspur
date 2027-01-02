// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, set anchors on the time axis (`apps/desktop/src/renderer/rooms/timeline`): where their marks are,
 * what the card of an anchor says, and deleting an anchor from it.
 */
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { AnchorView, DeviceView, SessionView } from "../../../../../../src/shared/api/index.ts";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../../../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { resetRoomStores } from "../../../../../../src/renderer/platform/index.ts";
import { renderToStaticMarkup } from "react-dom/server";
import { AnchorLink } from "../../../../../../src/renderer/rooms/timeline/axis/anchors/AnchorLink.tsx";
import { showsUndoMessage } from "../../../../../../src/renderer/shell/history.ts";
import { click, closeApps, getToasts, openApp, press, settleAfter } from "../../../../shell/shell-app.tsx";
import { findAnchoredDevice } from "../../../../../../src/renderer/model/deviceClock.ts";
import {
  findAnchorPlainDateTimeMs,
  findDeviceAnchor,
  hasOtherAnchorForSameDevice,
} from "../../../../../../src/renderer/rooms/timeline/model/anchors.ts";
import { getTracks } from "../../../../../../src/renderer/rooms/timeline/model/tracks.ts";
import { getAxisFraction, getAxisRange } from "../../../../../../src/renderer/model/axisRange.ts";

const ROOM = `/session/${SESSION_ID}/timeline`;
/** Ties the recorder's A-01 (6:10 in) to the start of the tripod camera's V-01. */
const ANCHOR = SESSION_VIEW.anchors[0]!;
const RECORDING = SESSION_VIEW.sources.find((source) => source.id === ANCHOR.a.sourceId)!;
const RANGE = getAxisRange(SESSION_VIEW)!;

/** A second anchor for the camera on the tripod: the recorder's A-01 at the start of V-02. */
const SECOND_TRIPOD_ANCHOR = createAnchor({ id: "anchor-2", b: { sourceId: "v2", atMediaMs: 0 } });

describe("the points of set anchors on the tracks", () => {
  it("puts one point on the track of each of the anchor's two files, at the anchor's moment", () => {
    // When
    const upperPoint = getTrackOfDevice(SESSION_VIEW, RECORDING.deviceId).anchorPointPlacements[0]!;
    const lowerPoint = getTrackOfDevice(SESSION_VIEW, "tripod").anchorPointPlacements[0]!;

    // Then
    const momentAxisFraction = getAxisFraction(RANGE, RECORDING.startPlainDateTimeMs! + ANCHOR.a.atMediaMs);
    expect(upperPoint.axisFraction).toBeCloseTo(momentAxisFraction);
    expect(lowerPoint.axisFraction).toBeCloseTo(momentAxisFraction);
    expect(upperPoint.id).not.toBe(lowerPoint.id);
  });

  it("lets each point say on which track the other one lies", () => {
    // Given: the phone's track is the third, the recorder's the first
    const phoneFile = SESSION_VIEW.sources.find(
      (source) => source.deviceId === "phone" && source.startPlainDateTimeMs !== null,
    )!;
    const sessionView = {
      ...SESSION_VIEW,
      anchors: [createAnchor({ id: "far", b: { sourceId: phoneFile.id, atMediaMs: 0 } })],
    };

    // When
    const tracks = getTracks(sessionView, RANGE);
    const upperPoint = tracks[0]!.anchorPointPlacements[0]!;
    const lowerPoint = tracks.find((track) => track.device?.id === "phone")!.anchorPointPlacements[0]!;

    // Then
    const phoneTrackIndex = tracks.findIndex((track) => track.device?.id === "phone");
    expect(upperPoint).toMatchObject({ trackIndex: 0, otherPointTrackIndex: phoneTrackIndex });
    expect(lowerPoint).toMatchObject({ trackIndex: phoneTrackIndex, otherPointTrackIndex: 0 });
  });

  it("lets each point say where on the axis the other one lies, apart when the anchor disagrees with the clocks", () => {
    // Given: the camera's point is a minute later than the recorder's, as with an overdetermined clock
    const sessionView = {
      ...SESSION_VIEW,
      anchors: [createAnchor({ b: { sourceId: ANCHOR.b.sourceId, atMediaMs: 60_000 } })],
    };

    // When
    const upperPoint = getTrackOfDevice(sessionView, RECORDING.deviceId).anchorPointPlacements[0]!;
    const lowerPoint = getTrackOfDevice(sessionView, "tripod").anchorPointPlacements[0]!;

    // Then
    expect(lowerPoint.axisFraction).toBeGreaterThan(upperPoint.axisFraction);
    expect(upperPoint.otherPointAxisFraction).toBe(lowerPoint.axisFraction);
    expect(lowerPoint.otherPointAxisFraction).toBe(upperPoint.axisFraction);
  });

  it("draws the line from the lower point up to the other one, slanted when they lie apart", () => {
    // When
    const markup = renderToStaticMarkup(<AnchorLink axisFraction={0.5} otherPointAxisFraction={0.25} trackCount={2} />);

    // Then: it spans from the left point to the right one, two tracks up, and starts at the lower point on the right
    expect(markup).toContain("--start-axis-fraction:25%");
    expect(markup).toContain("--length-axis-fraction:25%");
    expect(markup).toContain("--track-count:2");
    expect(markup).toContain('x1="1" y1="1" x2="0" y2="0"');
  });

  it("leaves out a point whose file has no position, and the line with it", () => {
    // Given
    const sessionView = {
      ...SESSION_VIEW,
      sources: SESSION_VIEW.sources.map((source) =>
        source.id === ANCHOR.a.sourceId ? { ...source, startPlainDateTimeMs: null, endPlainDateTimeMs: null } : source,
      ),
    };

    // When
    const points = getTracks(sessionView, RANGE).flatMap((track) => track.anchorPointPlacements);

    // Then
    expect(points).toHaveLength(1);
    expect(points[0]!.otherPointTrackIndex).toBeNull();
  });

  it("draws no line between two points on the same track", () => {
    // Given: both files of the anchor belong to the camera on the tripod
    const sessionView = { ...SESSION_VIEW, anchors: [createAnchor({ a: { sourceId: "v2", atMediaMs: 0 } })] };

    // When
    const points = getTrackOfDevice(sessionView, "tripod").anchorPointPlacements;

    // Then
    expect(points.every((point) => point.otherPointTrackIndex === point.trackIndex)).toBe(true);
    expect(getTracks(sessionView, RANGE).flatMap((track) => track.anchorPointPlacements)).toHaveLength(2);
  });

  it.each`
    distanceMs | expectedMarkCount | case
    ${0}       | ${1}              | ${"at the same moment, one mark instead of two on top of each other"}
    ${400}     | ${1}              | ${"less than half a second apart, which the axis writes as the same time"}
    ${60_000}  | ${2}              | ${"a minute apart, each its own"}
  `("draws two points of one anchor on the same track $case", ({ distanceMs, expectedMarkCount }) => {
    // Given: the anchor ties the start of the tripod camera's second video to a point of its first one
    const [firstVideo, secondVideo] = ["v1", "v2"].map((id) =>
      SESSION_VIEW.sources.find((source) => source.id === id)!,
    );
    const sameMomentMediaMs = secondVideo!.startPlainDateTimeMs! - firstVideo!.startPlainDateTimeMs!;
    const sessionView = {
      ...SESSION_VIEW,
      anchors: [
        createAnchor({
          a: { sourceId: "v2", atMediaMs: 0 },
          b: { sourceId: "v1", atMediaMs: sameMomentMediaMs + distanceMs },
        }),
      ],
    };

    // When
    const points = getTracks(sessionView, RANGE).flatMap((track) => track.anchorPointPlacements);

    // Then
    expect(points).toHaveLength(expectedMarkCount);
    expect(points[0]!.otherPointTrackIndex).toBe(expectedMarkCount === 1 ? null : points[0]!.trackIndex);
  });

  it("gives each point the labels of both files and the moment as its own file places it", () => {
    // When
    const lowerPoint = getTrackOfDevice(SESSION_VIEW, "tripod").anchorPointPlacements[0]!;

    // Then
    expect(lowerPoint.fileLabels).toEqual(["A-01", "V-01"]);
    expect(lowerPoint.momentPlainDateTimeMs).toBe(
      SESSION_VIEW.sources.find((source) => source.id === ANCHOR.b.sourceId)!.startPlainDateTimeMs! +
        ANCHOR.b.atMediaMs,
    );
  });

  it("puts several anchors of one device each on the track", () => {
    // Given
    const sessionView = { ...SESSION_VIEW, anchors: [ANCHOR, SECOND_TRIPOD_ANCHOR] };

    // When
    const points = getTrackOfDevice(sessionView, "tripod").anchorPointPlacements;

    // Then
    expect(points.map((point) => point.anchor.id)).toEqual([ANCHOR.id, SECOND_TRIPOD_ANCHOR.id]);
  });
});

describe("what a set anchor says", () => {
  it("names the device that is not the reference clock as the one it sets", () => {
    expect(findAnchoredDevice(ANCHOR, SESSION_VIEW)?.id).toBe("tripod");
    // The same anchor with its points the other way round.
    expect(findAnchoredDevice(createAnchor({ a: ANCHOR.b, b: ANCHOR.a }), SESSION_VIEW)?.id).toBe("tripod");
  });

  it("finds no device for a file that is gone from the session", () => {
    expect(findAnchoredDevice(createAnchor({ b: { sourceId: "gone", atMediaMs: 0 } }), SESSION_VIEW)).toBeNull();
  });

  it("finds the anchor that sets a device's clock, and none for the reference clock", () => {
    expect(findDeviceAnchor(SESSION_VIEW, "tripod")).toBe(ANCHOR);
    expect(findDeviceAnchor(SESSION_VIEW, RECORDING.deviceId!)).toBeNull();
    expect(findDeviceAnchor(SESSION_VIEW, "phone")).toBeNull();
  });

  it("knows whether another anchor sets the same device's clock", () => {
    // Given
    const sessionView = { ...SESSION_VIEW, anchors: [ANCHOR, SECOND_TRIPOD_ANCHOR] };

    // Then
    expect(hasOtherAnchorForSameDevice(ANCHOR, SESSION_VIEW)).toBe(false);
    expect(hasOtherAnchorForSameDevice(ANCHOR, sessionView)).toBe(true);
    expect(hasOtherAnchorForSameDevice(createAnchor({ b: { sourceId: "gone", atMediaMs: 0 } }), sessionView)).toBe(
      false,
    );
  });

  it("takes the anchor's moment from the first file that has a position", () => {
    // Given
    const withoutFirstPosition = {
      sources: SESSION_VIEW.sources.map((source) =>
        source.id === ANCHOR.a.sourceId ? { ...source, startPlainDateTimeMs: null } : source,
      ),
    };
    const secondFile = SESSION_VIEW.sources.find((source) => source.id === ANCHOR.b.sourceId)!;

    // Then
    expect(findAnchorPlainDateTimeMs(ANCHOR, SESSION_VIEW)).toBe(RECORDING.startPlainDateTimeMs! + ANCHOR.a.atMediaMs);
    expect(findAnchorPlainDateTimeMs(ANCHOR, withoutFirstPosition)).toBe(
      secondFile.startPlainDateTimeMs! + ANCHOR.b.atMediaMs,
    );
    expect(findAnchorPlainDateTimeMs(ANCHOR, { sources: [] })).toBeNull();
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
    [...getRoom().querySelectorAll<HTMLElement>("dialog")].find((dialog) => dialog.textContent.includes("Anker: A-01"));
  const getMenuItem = (text: string) =>
    [...getRoom().querySelectorAll('[role="menuitem"]')].find((item) => item.textContent.includes(text));
  const getDeviceClockRow = (deviceLabel: string) =>
    [...getRoom().querySelectorAll("tbody tr")].find((row) => row.textContent.includes(deviceLabel))!;

  it("marks both points of an anchor on the axis, each a button named by what the anchor ties", async () => {
    // When
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW });

    // Then
    const marks = getAnchorMarks();
    expect(marks).toHaveLength(2);
    // Not the view's German `description`, but the labels and the time in the words of the UI.
    expect(marks.map((mark) => mark.getAttribute("aria-label"))).toEqual([
      "Anker: A-01 = V-01 bei 10:08:10",
      "Anker: A-01 = V-01 bei 10:08:10",
    ]);
    expect(marks.map((mark) => mark.getAttribute("aria-expanded"))).toEqual(["false", "false"]);
    expect(findAnchorCard()).toBeUndefined();
  });

  it("opens the card from a mark and says what the anchor ties, when, how it was found, how exactly and what follows", async () => {
    // Given
    const { history } = await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW });

    // When
    await click(getAnchorMarks()[1]);

    // Then
    const card = findAnchorCard()!;
    expect(card.querySelector("h2")!.textContent).toBe("Anker: A-01 = V-01");
    expect(card.textContent).toContain(
      "Derselbe Moment um 10:08:10 Uhr, an gleichen Geräuschen erkannt, auf 0,1\u00a0s genau.",
    );
    expect(card.textContent).toContain("Daraus folgt: Kamera Stativ geht 2:47 vor.");
    expect(getAnchorMarks().map((mark) => mark.getAttribute("aria-expanded"))).toEqual(["true", "true"]);
    expect(history.location.search).toContain(`anchor=${ANCHOR.id}`);
  });

  it.each`
    kind                   | sentence
    ${"sharp-sound"}       | ${"an gleichen Geräuschen erkannt,"}
    ${"audio-correlation"} | ${"an gleichen Geräuschen erkannt,"}
    ${"manual"}            | ${"von Hand gezeigt,"}
  `("says of an anchor of the kind $kind: $sentence", async ({ kind, sentence }) => {
    // Given
    const sessionView = { ...SESSION_VIEW, anchors: [createAnchor({ kind, note: "Tür fällt zu" })] };
    await openApp(ROOM, PROJECT, { getSession: async () => sessionView });

    // When
    await click(getAnchorMarks()[0]);

    // Then
    expect(findAnchorCard()!.textContent).toContain(sentence);
    expect(findAnchorCard()!.textContent).toContain("Tür fällt zu");
  });

  it.each`
    kind                   | note                             | matchingSharpSoundCount | noteLine
    ${"sharp-sound"}       | ${""}                            | ${3}                    | ${"3 kurze, laute Geräusche passen zusammen"}
    ${"sharp-sound"}       | ${""}                            | ${1}                    | ${"Ein kurzes, lautes Geräusch passt zusammen"}
    ${"audio-correlation"} | ${""}                            | ${null}                 | ${"Tonspuren stimmen überein"}
    ${"sharp-sound"}       | ${"2 Klatscher passen zusammen"} | ${null}                 | ${"2 Klatscher passen zusammen"}
    ${"sharp-sound"}       | ${"Tür fällt zu"}                | ${3}                    | ${"Tür fällt zu"}
  `(
    "shows the note “$noteLine” for a $kind anchor with the note “$note” and $matchingSharpSoundCount matching sharp sounds",
    async ({ kind, note, matchingSharpSoundCount, noteLine }) => {
      // Given
      const sessionView = { ...SESSION_VIEW, anchors: [createAnchor({ kind, note, matchingSharpSoundCount })] };
      await openApp(ROOM, PROJECT, { getSession: async () => sessionView });

      // When
      await click(getAnchorMarks()[0]);

      // Then: one line below the moment, after the sentence how the anchor was found
      const paragraphs = [...findAnchorCard()!.querySelectorAll("p")].map((paragraph) => paragraph.textContent);
      expect(paragraphs[1]).toBe(noteLine);
    },
  );

  it("shows no note line for an anchor set by hand without a note", async () => {
    // Given
    const sessionView = {
      ...SESSION_VIEW,
      anchors: [createAnchor({ kind: "manual", note: "", matchingSharpSoundCount: null })],
    };
    await openApp(ROOM, PROJECT, { getSession: async () => sessionView });

    // When
    await click(getAnchorMarks()[0]);

    // Then: the sentence about the moment is followed directly by what follows for the clock
    const paragraphs = [...findAnchorCard()!.querySelectorAll("p")].map((paragraph) => paragraph.textContent);
    expect(paragraphs[0]).toContain("von Hand gezeigt");
    expect(paragraphs[1]).toBe("Daraus folgt: Kamera Stativ geht 2:47 vor.");
  });

  it.each`
    uncertaintyMs | precisionClause
    ${20}         | ${"auf 0,02\u00a0s genau."}
    ${50}         | ${"auf 0,05\u00a0s genau."}
    ${1_000}      | ${"auf 1\u00a0s genau."}
    ${30_000}     | ${"auf 30\u00a0s genau."}
    ${300_000}    | ${"auf 5\u00a0Min. genau."}
  `(
    "says of an anchor whose points meet to ±$uncertaintyMs ms: $precisionClause",
    async ({ uncertaintyMs, precisionClause }) => {
      // Given
      const sessionView = { ...SESSION_VIEW, anchors: [createAnchor({ uncertaintyMs })] };
      await openApp(ROOM, PROJECT, { getSession: async () => sessionView });

      // When
      await click(getAnchorMarks()[0]);

      // Then
      expect(findAnchorCard()!.textContent).toContain(`an gleichen Geräuschen erkannt, ${precisionClause}`);
    },
  );

  it("leads to the card from the menu of the device's clock, only for a device an anchor sets", async () => {
    // Given
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW });
    expect(getDeviceClockRow("Handy Testperson A").textContent).not.toContain("Anker ansehen oder löschen…");

    // When
    await click(getMenuItem("Anker ansehen oder löschen…"));

    // Then
    expect(findAnchorCard()).toBeDefined();
  });

  it("closes the card with its button and takes the anchor out of the address", async () => {
    // Given
    const { history } = await openApp(`${ROOM}?anchor=${ANCHOR.id}`, PROJECT, { getSession: async () => SESSION_VIEW });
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
      ...SESSION_VIEW,
      anchors: [],
      devices: SESSION_VIEW.devices.map((device) => (device.id === "tripod" ? { ...device, offsetMs: null } : device)),
    };
    const removeAnchor = vi.fn(async () => withoutAnchor);
    const { history } = await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW, removeAnchor });
    await click(getAnchorMarks()[0]);

    // When
    if (way === "button")
      await click(
        [...findAnchorCard()!.querySelectorAll("button")].find((button) =>
          button.textContent.startsWith("Anker löschen"),
        ),
      );
    else await press({ key: "Delete" });

    // Then
    expect(removeAnchor).toHaveBeenCalledExactlyOnceWith(ANCHOR.id);
    expect(findAnchorCard()).toBeUndefined();
    expect(getAnchorMarks()).toHaveLength(0);
    expect(history.location.search).not.toContain("anchor=");
    expect(document.activeElement?.hasAttribute("data-item-id")).toBe(true);
  });

  it("does not delete anything with the key while no card is open", async () => {
    // Given
    const removeAnchor = vi.fn(async () => SESSION_VIEW);
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW, removeAnchor });

    // When
    await press({ key: "Delete" });

    // Then
    expect(removeAnchor).not.toHaveBeenCalled();
  });

  it("says how an anchor was found without a time while neither of its files has a position", async () => {
    // Given
    const sessionView = {
      ...SESSION_VIEW,
      sources: SESSION_VIEW.sources.map((source) =>
        source.id === ANCHOR.a.sourceId || source.id === ANCHOR.b.sourceId
          ? { ...source, startPlainDateTimeMs: null, endPlainDateTimeMs: null }
          : source,
      ),
    };

    // When
    await openApp(`${ROOM}?anchor=${ANCHOR.id}`, PROJECT, { getSession: async () => sessionView });

    // Then
    expect(getAnchorMarks()).toHaveLength(0);
    expect(findAnchorCard()!.textContent).toContain(
      "Derselbe Moment in beiden Dateien, an gleichen Geräuschen erkannt, auf 0,1\u00a0s genau.",
    );
  });

  it("counts the whole days of a clock on a wrong day into what follows, as the table of clocks does", async () => {
    // Given: the tripod camera's date was corrected by a day back
    const withDateShift = (device: DeviceView) => (device.id === "tripod" ? { ...device, dateShiftDays: -1 } : device);
    const sessionView = {
      ...SESSION_VIEW,
      allDevices: SESSION_VIEW.allDevices.map(withDateShift),
      devices: SESSION_VIEW.devices.map(withDateShift),
    };

    // When
    await openApp(`${ROOM}?anchor=${ANCHOR.id}`, PROJECT, { getSession: async () => sessionView });

    // Then
    expect(findAnchorCard()!.textContent).toContain("Daraus folgt: Kamera Stativ geht 1 Tag 2:47 vor.");
  });

  it("says that the clock is right where its offset is too small for whole seconds", async () => {
    // Given: the tripod camera turned out to be a fifth of a second behind
    const withSmallOffset = (device: DeviceView) => (device.id === "tripod" ? { ...device, offsetMs: -200 } : device);
    const sessionView = {
      ...SESSION_VIEW,
      allDevices: SESSION_VIEW.allDevices.map(withSmallOffset),
      devices: SESSION_VIEW.devices.map(withSmallOffset),
    };

    // When
    await openApp(`${ROOM}?anchor=${ANCHOR.id}`, PROJECT, { getSession: async () => sessionView });

    // Then: no “0:00 nach”, neither on the card nor elsewhere in the room
    expect(findAnchorCard()!.textContent).toContain("Daraus folgt: Kamera Stativ geht richtig.");
    expect(document.body.textContent).not.toContain("0:00 nach");
  });

  it("says that the clock stays synced when another anchor sets it as well", async () => {
    // Given
    const sessionView = { ...SESSION_VIEW, anchors: [ANCHOR, SECOND_TRIPOD_ANCHOR] };

    // When
    await openApp(`${ROOM}?anchor=${ANCHOR.id}`, PROJECT, { getSession: async () => sessionView });

    // Then
    expect(findAnchorCard()!.textContent).toContain("Die anderen Anker halten die Uhr abgeglichen.");
    expect(findAnchorCard()!.textContent).not.toContain("Ohne Anker gilt die Uhr wieder als nicht abgeglichen.");
  });

  it("deletes the anchor once when the key is pressed again while the first deletion runs", async () => {
    // Given
    let finishDeletion = () => {};
    const removeAnchor = vi.fn(
      () =>
        new Promise<SessionView>((resolve) => {
          finishDeletion = () => resolve({ ...SESSION_VIEW, anchors: [] });
        }),
    );
    await openApp(`${ROOM}?anchor=${ANCHOR.id}`, PROJECT, { getSession: async () => SESSION_VIEW, removeAnchor });

    // When
    await press({ key: "Delete" });
    await press({ key: "Delete" });
    await settleAfter(() => finishDeletion());

    // Then
    expect(removeAnchor).toHaveBeenCalledOnce();
    expect(findAnchorCard()).toBeUndefined();
  });

  it("keeps the card open and says what went wrong when the anchor cannot be deleted", async () => {
    // Given
    const removeAnchor = vi.fn(async () => Promise.reject(new Error("kaputt")));
    const { history } = await openApp(`${ROOM}?anchor=${ANCHOR.id}`, PROJECT, {
      getSession: async () => SESSION_VIEW,
      removeAnchor,
    });

    // When
    await press({ key: "Delete" });

    // Then
    expect(getToasts()).toHaveLength(1);
    expect(findAnchorCard()).toBeDefined();
    expect(history.location.search).toContain(`anchor=${ANCHOR.id}`);
  });

  it("leaves the item Tab reaches on the axis as it was when a mark takes the focus", async () => {
    // Given: the focus went to an item that is not the first
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW });
    const items = [...getRoom().querySelectorAll<HTMLElement>("[data-item-id]")];
    const secondItem = items[1]!;
    await settleAfter(() => secondItem.focus());

    // When
    await settleAfter(() => getAnchorMarks()[0]!.focus());

    // Then
    expect(items.filter((item) => item.tabIndex === 0)).toEqual([secondItem]);
  });

  it("closes the card of an anchor that is gone from the session", async () => {
    // When
    const { history } = await openApp(`${ROOM}?anchor=gone`, PROJECT, { getSession: async () => SESSION_VIEW });

    // Then
    expect(findAnchorCard()).toBeUndefined();
    expect(history.location.search).not.toContain("anchor=");
  });
});

function createAnchor(more: Partial<AnchorView>): AnchorView {
  return { ...ANCHOR, ...more };
}

function getTrackOfDevice(sessionView: SessionView, deviceId: string | null) {
  return getTracks(sessionView, RANGE).find((track) => (track.device?.id ?? null) === deviceId)!;
}
