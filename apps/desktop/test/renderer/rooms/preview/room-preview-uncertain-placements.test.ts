/**
 * The files that lie uncertain, as the lead of the room “Vorschau” counts them
 * (`rooms/preview/uncertainPlacementNote/uncertainPlacements.ts`).
 */
import type { SourceKind } from "@feldspur/core";
import { describe, expect, it } from "vite-plus/test";
import { SESSION_VIEW } from "../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { createSourceView } from "../../../../src/renderer/gallery/fixtures/material-fixture.ts";
import { findUncertainPlacements } from "../../../../src/renderer/rooms/preview/uncertainPlacementNote/uncertainPlacements.ts";
import type { DeviceView, SessionView, SourceView } from "../../../../src/shared/api/index.ts";

const UNSYNCED_PHONE = createDevice("phone");
const UNSYNCED_CAMERA = createDevice("camera");
const SYNCED_RECORDER = createDevice("recorder", { offsetMs: 0 });

describe("the files of a session that lie uncertain", () => {
  it("are none when every place is certain", () => {
    const certainPhoto = createUncertainSource("f1", "photo", "phone", { placementStatus: "ok" });
    expect(findUncertainPlacements(createView([certainPhoto], [UNSYNCED_PHONE]))).toBeNull();
  });

  it.each`
    kinds                 | fileKind
    ${["photo", "photo"]} | ${"photos"}
    ${["video", "audio"]} | ${"recordings"}
    ${["photo", "video"]} | ${"files"}
    ${["note"]}           | ${"files"}
  `("of the kinds $kinds are worded as $fileKind", ({ kinds, fileKind }) => {
    const sources = (kinds as SourceKind[]).map((sourceKind, sourceIndex) =>
      createUncertainSource(`s${sourceIndex}`, sourceKind, "phone"),
    );
    const uncertainPlacements = findUncertainPlacements(createView(sources, [UNSYNCED_PHONE]));
    expect(uncertainPlacements).toMatchObject({ count: kinds.length, fileKind });
  });

  it("do not count diary scans and the further images of a photo stack", () => {
    // Given: an uncertain photo, a further image of its stack and a diary scan, all with the status “check”
    const sources = [
      createUncertainSource("f1", "photo", "phone", { furtherImageIds: ["f2"] }),
      createUncertainSource("f2", "photo", "phone", { mainImageId: "f1" }),
      createUncertainSource("t1", "diary", "phone"),
    ];
    // Then: one photo is counted
    expect(findUncertainPlacements(createView(sources, [UNSYNCED_PHONE]))).toMatchObject({
      count: 1,
      fileKind: "photos",
    });
  });

  it("name the first file that waits for a device's clock, and every such device once", () => {
    // Given: a photo whose place rests on a typed time, then two that wait for the phone's clock and one for the
    // camera's
    const sources = [
      createUncertainSource("f1", "photo", "phone", { placementClock: "reference" }),
      createUncertainSource("f2", "photo", "phone"),
      createUncertainSource("f3", "photo", "phone"),
      createUncertainSource("f4", "photo", "camera"),
    ];
    const uncertainPlacements = findUncertainPlacements(createView(sources, [UNSYNCED_PHONE, UNSYNCED_CAMERA]));
    // Then: “Uhr abgleichen” leads to the first waiting one, and both devices are named
    expect(uncertainPlacements?.count).toBe(4);
    expect(uncertainPlacements?.firstSourceIdWaitingForDeviceClock).toBe("f2");
    expect(uncertainPlacements?.unsyncedDevices.map((device) => device.id)).toEqual(["phone", "camera"]);
  });

  it("name no file to sync when no device's clock is the reason", () => {
    // Given: an uncertain recording of a device whose clock is synced
    const sources = [createUncertainSource("a1", "audio", "recorder")];
    // Then: there is nothing “Uhr abgleichen” could lead to
    expect(findUncertainPlacements(createView(sources, [SYNCED_RECORDER]))).toMatchObject({
      count: 1,
      firstSourceIdWaitingForDeviceClock: null,
      unsyncedDevices: [],
    });
  });
});

function createDevice(id: string, change: Partial<DeviceView> = {}): DeviceView {
  return {
    ...SESSION_VIEW.devices[0]!,
    id,
    label: id,
    isReference: false,
    offsetMs: null,
    ...change,
  };
}

/** A file whose place is only assumed, lying by the clock of `deviceId`. */
function createUncertainSource(
  id: string,
  sourceKind: SourceKind,
  deviceId: string,
  change: Partial<SourceView> = {},
): SourceView {
  return createSourceView({
    id,
    label: id,
    sourceKind,
    fileName: `${id}.bin`,
    deviceId,
    startPlainDateTimeMs: 1000,
    placementClock: "device",
    placementStatus: "check",
    ...change,
  });
}

function createView(sources: SourceView[], devices: DeviceView[]): SessionView {
  return {
    ...SESSION_VIEW,
    sources,
    devices,
  };
}
