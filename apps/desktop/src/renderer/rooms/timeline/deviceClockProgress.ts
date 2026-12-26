/**
 * How far the task “Uhren” has come: how many clocks of the session's devices are synced and how many still wait.
 * The count on the tab “Uhren”, the summary “Die Zeitachse steht.” and the main button “Weiter zur Transkription” in
 * the header (through `shell`) read it here, so they agree.
 */
import type { SessionView } from "../../../shared/api.ts";

/** How many clocks still wait for a sync: devices with a clock, not the reference, without an offset yet. */
export function countOpenDeviceClocks(sessionView: Pick<SessionView, "devices">): number {
  return getMeasuredDevices(sessionView).filter((device) => device.offsetMs === null).length;
}

/** How many clocks are synced to the reference clock, which itself does not count. */
export function countSyncedDeviceClocks(sessionView: Pick<SessionView, "devices">): number {
  return getMeasuredDevices(sessionView).filter((device) => device.offsetMs !== null).length;
}

/**
 * Whether the room's work is done: the session has devices with a clock, and every clock is synced. Then the room
 * says “Die Zeitachse steht.”, and the way on to the next room is the main button of the header (design
 * `zeitachse-fertig`). A session without a device with a clock has nothing on the axis yet, so nothing is done.
 */
export function isEveryDeviceClockSynced(sessionView: Pick<SessionView, "devices">): boolean {
  return sessionView.devices.length > 0 && countOpenDeviceClocks(sessionView) === 0;
}

/** The devices whose clock is measured against the reference clock: every device with a clock but the reference. */
function getMeasuredDevices(sessionView: Pick<SessionView, "devices">) {
  return sessionView.devices.filter((device) => !device.isReference);
}
