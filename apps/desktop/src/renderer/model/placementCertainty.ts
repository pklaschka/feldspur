/**
 * How certain the place of a file on the time axis is, and which device's clock would settle an uncertain one. Pure
 * functions over the session's view.
 */
import type { DeviceView, SessionView, SourceView } from "../../shared/api/index.ts";

/**
 * Whether Feldspur only assumes where a file is placed: the time axis draws it dashed (hollow for a photo) until its
 * device's clock is synced or the researcher confirms the place. A file without a place at all (`unplaced`) is not
 * uncertain, it is not on the axis.
 */
export function isPlacementUncertain(source: SourceView): boolean {
  return source.placementStatus === "check";
}

/**
 * Whether the file's pieces of time evidence contradict each other and nobody has decided between them yet, or the
 * decision is out of date (“Neu prüfen”): the time axis hangs the sign “≠” at the file, the task “Zu entscheiden”
 * lists it.
 */
export function hasOpenConflict(source: SourceView): boolean {
  return source.conflict.state === "open" || source.conflict.state === "stale";
}

/**
 * The device whose unsynced clock keeps a file's place uncertain: the place follows the device's clock, and that clock
 * has neither an offset nor is it the reference. Whether the file is uncertain at all says `isPlacementUncertain`.
 *
 * @returns `null` when the file's place does not wait for its device's clock.
 */
export function findUnsyncedDeviceOf(source: SourceView, sessionView: SessionView): DeviceView | null {
  if (source.placementClock !== "device") return null;
  const device = sessionView.devices.find((candidate) => candidate.id === source.deviceId);
  return device && !device.isReference && device.offsetMs === null ? device : null;
}
