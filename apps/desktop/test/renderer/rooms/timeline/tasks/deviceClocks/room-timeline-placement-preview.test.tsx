// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, what the axis shows of a change to a device's clock
 * (`apps/desktop/src/renderer/rooms/timeline/axis/placementPreview/placementPreview.ts`): the first point of the anchor that is being set,
 * where the device's files would move, and where they lay before a clock was synced.
 */
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { SessionView } from "../../../../../../src/shared/api/index.ts";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../../../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { resetRoomStores } from "../../../../../../src/renderer/platform/index.ts";
import {
  getJustSyncedPlacementPreview,
  getPendingAnchorPlacementPreview,
} from "../../../../../../src/renderer/rooms/timeline/axis/placementPreview/placementPreview.ts";
import { getTracks, type TimelineItem } from "../../../../../../src/renderer/rooms/timeline/axis/tracks/tracks.ts";
import { click, closeApps, openApp, type } from "../../../../shell/shell-app.tsx";
import { getAxisRange } from "../../../../../../src/renderer/session/axisRange.ts";

const ROOM = `/session/${SESSION_ID}/timeline`;
const RANGE = getAxisRange(SESSION_VIEW)!;
const TRACKS = getTracks(SESSION_VIEW, RANGE);
const PHOTO_TRACK = getTrack("camera");
const PHONE_TRACK = getTrack("phone");
const FIRST_PHOTO = getFileItem(PHOTO_TRACK.timelineItems[0]);

const AFTER_ACCEPTING: SessionView = {
  ...SESSION_VIEW,
  devices: SESSION_VIEW.devices.map(withSyncedPhone),
  allDevices: SESSION_VIEW.allDevices.map(withSyncedPhone),
  sources: SESSION_VIEW.sources.map((source) =>
    source.deviceId === "phone" && source.startPlainDateTimeMs !== null
      ? {
          ...source,
          startPlainDateTimeMs: source.startPlainDateTimeMs - 12_000,
          endPlainDateTimeMs: source.endPlainDateTimeMs! - 12_000,
          correctionMs: -12_000,
          placementStatus: "ok",
        }
      : source,
  ),
  // As the main process answers the change: where the phone's files lay before.
  placementsBeforeChange: SESSION_VIEW.sources.flatMap((source) =>
    source.deviceId === "phone" && source.startPlainDateTimeMs !== null
      ? [{ sourceId: source.id, startPlainDateTimeMs: source.startPlainDateTimeMs }]
      : [],
  ),
  proposals: [],
};

describe("what a track shows of the anchor that is being set", () => {
  const pendingAnchor = {
    deviceClockPoint: { sourceId: FIRST_PHOTO.source.id, atMediaMs: 0 },
    referencePoint: null,
    anchorOffsetMs: null,
  };

  it("marks the first point on the track of its device and nothing on the others", () => {
    // When
    const placementPreview = getPendingAnchorPlacementPreview(PHOTO_TRACK, RANGE, pendingAnchor);

    // Then
    expect(placementPreview).toMatchObject({
      pendingAnchorPoint: { axisFraction: FIRST_PHOTO.startAxisFraction, anchorPointKind: "deviceClock" },
      ghosts: [],
      placementChange: null,
    });
    expect(getPendingAnchorPlacementPreview(PHONE_TRACK, RANGE, pendingAnchor)).toBeNull();
    expect(getPendingAnchorPlacementPreview(PHOTO_TRACK, RANGE, null)).toBeNull();
  });

  it("marks the second point on the track of the recording it was shown in", () => {
    // Given: the same moment was shown 5 s into the tripod's first video
    const tripodTrack = getTrack("tripod");
    const video = getFileItem(tripodTrack.timelineItems[0]);
    const withSecondPoint = { ...pendingAnchor, referencePoint: { sourceId: video.source.id, atMediaMs: 5_000 } };

    // When
    const placementPreview = getPendingAnchorPlacementPreview(tripodTrack, RANGE, withSecondPoint)!;

    // Then
    expect(placementPreview.pendingAnchorPoint?.anchorPointKind).toBe("reference");
    expect(placementPreview.pendingAnchorPoint!.axisFraction).toBeGreaterThan(video.startAxisFraction);
    expect(placementPreview.ghosts).toEqual([]);
    expect(
      getPendingAnchorPlacementPreview(PHOTO_TRACK, RANGE, withSecondPoint)!.pendingAnchorPoint?.anchorPointKind,
    ).toBe("deviceClock");
  });

  it("shows each file where it would lie once the offset follows: later for a clock that runs behind", () => {
    // Given: the clock runs 1:03 behind
    const withOffset = { ...pendingAnchor, anchorOffsetMs: -63_000 };

    // When
    const placementPreview = getPendingAnchorPlacementPreview(PHOTO_TRACK, RANGE, withOffset)!;

    // Then
    expect(placementPreview.ghostPlacement).toBe("after");
    expect(placementPreview.ghosts).toHaveLength(PHOTO_TRACK.timelineItems.length);
    expect(placementPreview.ghosts[0]!.startAxisFraction).toBeGreaterThan(FIRST_PHOTO.startAxisFraction);
    expect(placementPreview.ghosts[0]!.lengthAxisFraction).toBeNull();
    expect(placementPreview.placementChange).toEqual({
      axisFraction: placementPreview.ghosts[0]!.startAxisFraction,
      placementChangeDurationMs: 63_000,
    });
  });

  it("writes how far files move after the first point when they move earlier, so its mark does not cover the words", () => {
    // Given: the clock runs 1:03 ahead, so the photos would lie earlier, left of the first point
    const withOffset = { ...pendingAnchor, anchorOffsetMs: 63_000 };

    // When
    const placementPreview = getPendingAnchorPlacementPreview(PHOTO_TRACK, RANGE, withOffset)!;

    // Then
    expect(placementPreview.ghosts[0]!.startAxisFraction).toBeLessThan(FIRST_PHOTO.startAxisFraction);
    expect(placementPreview.placementChange).toEqual({
      axisFraction: FIRST_PHOTO.startAxisFraction,
      placementChangeDurationMs: -63_000,
    });
  });

  it.each`
    place                                                            | placementBasisKind | placementClock | isMoved
    ${"rests on a time typed by hand"}                               | ${"manual"}        | ${"true"}      | ${false}
    ${"was confirmed and the confirmation follows the device clock"} | ${"checked"}       | ${"device"}    | ${true}
    ${"was confirmed as it lay by a time that is true already"}      | ${"checked"}       | ${"true"}      | ${false}
  `(
    "moves the first photo along (isMoved: $isMoved) when its place $place, as the main process says",
    ({ placementBasisKind, placementClock, isMoved }) => {
      // Given: the main process says which clock the first photo's place follows
      const viewWithFirstPhoto: SessionView = {
        ...SESSION_VIEW,
        sources: SESSION_VIEW.sources.map((source) =>
          source.id === FIRST_PHOTO.source.id ? { ...source, placementBasisKind, placementClock } : source,
        ),
      };
      const photoTrack = getTracks(viewWithFirstPhoto, RANGE).find((track) => track.device?.id === "camera")!;

      // When
      const placementPreview = getPendingAnchorPlacementPreview(photoTrack, RANGE, {
        ...pendingAnchor,
        anchorOffsetMs: -63_000,
      })!;

      // Then: the other photos move in any case
      const ghostItemIds = placementPreview.ghosts.map((ghost) => ghost.itemId);
      expect(ghostItemIds.includes(FIRST_PHOTO.id)).toBe(isMoved);
      expect(ghostItemIds.filter((itemId) => itemId !== FIRST_PHOTO.id)).toEqual(
        PHOTO_TRACK.timelineItems.slice(1).map((item) => item.id),
      );
    },
  );

  it("shows no ghost for a move of less than half a second, which would read “rückt 0:00 Min.”", () => {
    // When
    const placementPreview = getPendingAnchorPlacementPreview(PHOTO_TRACK, RANGE, {
      ...pendingAnchor,
      anchorOffsetMs: -300,
    })!;

    // Then
    expect(placementPreview.ghosts).toEqual([]);
    expect(placementPreview.placementChange).toBeNull();
  });

  it("shows no ghost when the files would stay where they lie", () => {
    // When
    const placementPreview = getPendingAnchorPlacementPreview(PHOTO_TRACK, RANGE, {
      ...pendingAnchor,
      anchorOffsetMs: 0,
    })!;

    // Then
    expect(placementPreview.ghosts).toEqual([]);
    expect(placementPreview.placementChange).toBeNull();
  });
});

describe("what a track shows right after its clock was synced", () => {
  const previousStartBySourceId = new Map(
    SESSION_VIEW.sources.flatMap((source) =>
      source.startPlainDateTimeMs === null ? [] : [[source.id, source.startPlainDateTimeMs]],
    ),
  );
  const tracksAfterAccepting = getTracks(AFTER_ACCEPTING, RANGE);
  const phoneTrackAfterAccepting = tracksAfterAccepting.find((track) => track.device?.id === "phone")!;

  it("shows the files that moved where they lay before", () => {
    // When
    const placementPreview = getJustSyncedPlacementPreview(
      phoneTrackAfterAccepting,
      RANGE,
      ["phone"],
      previousStartBySourceId,
    )!;

    // Then
    expect(placementPreview.ghostPlacement).toBe("before");
    expect(placementPreview.ghosts.map((ghost) => ghost.startAxisFraction)).toEqual(
      PHONE_TRACK.timelineItems.map((item) => item.startAxisFraction),
    );
    expect(placementPreview.pendingAnchorPoint).toBeNull();
  });

  it("shows nothing for other devices, for a clock that is no longer synced, and when nothing moved", () => {
    expect(getJustSyncedPlacementPreview(phoneTrackAfterAccepting, RANGE, [], previousStartBySourceId)).toBeNull();
    expect(getJustSyncedPlacementPreview(PHONE_TRACK, RANGE, ["phone"], previousStartBySourceId)).toBeNull();
    const startAfterAcceptingBySourceId = new Map(
      AFTER_ACCEPTING.sources.flatMap((source) =>
        source.startPlainDateTimeMs === null ? [] : [[source.id, source.startPlainDateTimeMs]],
      ),
    );
    expect(
      getJustSyncedPlacementPreview(phoneTrackAfterAccepting, RANGE, ["phone"], startAfterAcceptingBySourceId),
    ).toBeNull();
  });
});

describe("the time axis while a clock changes", () => {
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
  const getTrackElement = (deviceLabel: string) =>
    [...getRoom().querySelectorAll("li")].find((track) => track.querySelector("h3")?.textContent === deviceLabel)!;
  const getGhosts = (deviceLabel: string) => getTrackElement(deviceLabel).querySelectorAll("i[data-ghost-placement]");

  it("marks the first point while an anchor is set, says how far the files would move, and forgets both after", async () => {
    // Given
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW });

    // When
    await click(getButton(getClockRow("Fotos Gehege"), "Anker setzen"));

    // Then: the first point is marked, nothing moves yet
    const track = getTrackElement("Fotos Gehege");
    expect(track.querySelector('[role="img"][aria-label="Stelle 1"]')).not.toBeNull();
    expect(getGhosts("Fotos Gehege")).toHaveLength(0);

    // When: the same moment is the start of the tripod's video, so the clock runs 11:34 ahead
    await type(getTaskPanel().querySelector("select")!, "v1");

    // Then
    expect(getGhosts("Fotos Gehege").length).toBeGreaterThan(0);
    expect(getGhosts("Fotos Gehege")[0]!.getAttribute("data-ghost-placement")).toBe("after");
    expect(getTrackElement("Kamera Stativ").querySelector('[role="img"][aria-label="Stelle 2"]')).not.toBeNull();
    expect(track.hasAttribute("data-current")).toBe(true);
    expect(track.textContent).toContain("rückt 11:34 Min. früher");

    // When
    await click(getButton(getTaskPanel(), "Abbrechen"));

    // Then
    expect(getTrackElement("Fotos Gehege").querySelector('[aria-label="Stelle 1"]')).toBeNull();
    expect(getGhosts("Fotos Gehege")).toHaveLength(0);
  });

  it("shows where the files lay before as a suggestion is accepted, and lets them move from there into place", async () => {
    // Given
    const confirmAnchor = vi.fn(async () => AFTER_ACCEPTING);
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW, confirmAnchor });
    expect(getGhosts("Handy Testperson A")).toHaveLength(0);

    // When
    await click(getButton(getClockRow("Handy Testperson A"), "Übernehmen"));

    // Then: an outline where each file lay, and each moved file starts its move from there
    const ghosts = [...getGhosts("Handy Testperson A")] as HTMLElement[];
    expect(ghosts.length).toBeGreaterThan(0);
    expect(ghosts[0]!.getAttribute("data-ghost-placement")).toBe("before");
    const movingItems = [
      ...getTrackElement("Handy Testperson A").querySelectorAll<HTMLElement>("[data-moving-into-place]"),
    ];
    expect(movingItems.map((item) => item.style.getPropertyValue("--previous-start-axis-fraction"))).toEqual(
      ghosts.map((ghost) => ghost.style.getPropertyValue("--start-axis-fraction")),
    );
    expect(getTrackElement("Kamera Stativ").querySelector("[data-moving-into-place]")).toBeNull();
  });

  it("draws no outlines after “Rückgängig”, though the files lie elsewhere than before", async () => {
    // Given: undoing brings back an older anchor of the phone, whose files lay elsewhere still; as every answer to
    // undo, it names no file as moved
    const viewWithOlderAnchor: SessionView = {
      ...AFTER_ACCEPTING,
      sources: AFTER_ACCEPTING.sources.map((source) =>
        source.deviceId === "phone" && source.startPlainDateTimeMs !== null
          ? { ...source, startPlainDateTimeMs: source.startPlainDateTimeMs + 5_000 }
          : source,
      ),
      placementsBeforeChange: [],
    };
    let isAccepted = false;
    await openApp(ROOM, PROJECT, {
      getSession: async () => SESSION_VIEW,
      confirmAnchor: async () => {
        isAccepted = true;
        return AFTER_ACCEPTING;
      },
      getHistoryState: async () =>
        isAccepted
          ? { undo: "Vorschlag übernommen: Handy Testperson A", redo: null, serial: 1 }
          : { undo: null, redo: null, serial: 0 },
      undo: async () => ({
        label: "Anker gesetzt",
        project: PROJECT,
        sessionView: viewWithOlderAnchor,
        historyTarget: null,
      }),
    });
    await click(getButton(getClockRow("Handy Testperson A"), "Übernehmen"));
    expect(getGhosts("Handy Testperson A")).toHaveLength(AFTER_ACCEPTING.placementsBeforeChange.length);

    // When
    await click(
      [...document.querySelectorAll("[data-toast] button")].find((button) => button.textContent === "Rückgängig"),
    );

    // Then
    expect(getGhosts("Handy Testperson A")).toHaveLength(0);
  });
});

function getTrack(deviceId: string) {
  return TRACKS.find((track) => track.device?.id === deviceId)!;
}

/** An item of the axis that is a file; the test fails if it is a diary entry. */
function getFileItem(item: TimelineItem | undefined): Exclude<TimelineItem, { kind: "diaryEntry" }> {
  if (item?.kind !== "recording" && item?.kind !== "moment") expect.unreachable("a file on the axis");
  return item;
}

/** The session after the phone's suggestion was accepted: its clock runs 0:12 ahead, its files lie 12 s earlier. */
function withSyncedPhone<Device extends { id: string }>(device: Device) {
  return device.id === "phone" ? { ...device, offsetMs: 12_000, offsetBasis: "anchor" } : device;
}
