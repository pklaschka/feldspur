/**
 * How certain the place of a file is (`apps/desktop/src/renderer/model/placementCertainty.ts`): which files have a
 * place that Feldspur only assumes, and which device's clock would settle it.
 */
import { describe, expect, it } from "vite-plus/test";
import type { SessionView, SourceView } from "../../../src/shared/api/index.ts";
import { SESSION_VIEW } from "../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { createSourceView } from "../../../src/renderer/gallery/fixtures/material-fixture.ts";
import { findUnsyncedDeviceOf, isPlacementUncertain } from "../../../src/renderer/model/placementCertainty.ts";

const PHOTO = { id: "photo", label: "F-01", sourceKind: "photo", fileName: "IMG_0230.jpg" } as const;

describe("the placement of a file", () => {
  it.each`
    placementStatus | isUncertain
    ${"check"}      | ${true}
    ${"ok"}         | ${false}
    ${"unplaced"}   | ${false}
  `("with the status “$placementStatus” is uncertain: $isUncertain", ({ placementStatus, isUncertain }) => {
    expect(isPlacementUncertain(createSourceView({ ...PHOTO, placementStatus }))).toBe(isUncertain);
  });
});

describe("the device whose clock keeps a file uncertain", () => {
  const cameraPhoto: SourceView = createSourceView({
    ...PHOTO,
    deviceId: "camera",
    placementClock: "device",
    placementStatus: "check",
  });
  const getViewWithCamera = (change: Partial<SessionView["devices"][number]>): SessionView => ({
    ...SESSION_VIEW,
    devices: SESSION_VIEW.devices.map((device) =>
      device.id === "camera" ? { ...device, isReference: false, offsetMs: null, ...change } : device,
    ),
  });

  it("is its own device as long as that clock is not synced", () => {
    expect(findUnsyncedDeviceOf(cameraPhoto, getViewWithCamera({}))?.id).toBe("camera");
  });

  it.each`
    reason                                    | sourceChange                          | deviceChange
    ${"the clock is synced"}                  | ${{}}                                 | ${{ offsetMs: 0 }}
    ${"the device is the reference"}          | ${{}}                                 | ${{ isReference: true }}
    ${"the place follows a true time"}        | ${{ placementClock: "reference" }}    | ${{}}
    ${"the session does not know the device"} | ${{ deviceId: "not-in-the-session" }} | ${{}}
  `("is none when $reason", ({ sourceChange, deviceChange }) => {
    expect(findUnsyncedDeviceOf({ ...cameraPhoto, ...sourceChange }, getViewWithCamera(deviceChange))).toBeNull();
  });
});
