/**
 * How a device's clock stands, as every part of the UI says it: the room “Material” in the head of a device, the room
 * “Zeitachse” in the head of its track and in the table of clocks. It is read off the project's state (the session's
 * view), so it lives here and not in one of the rooms, which do not know each other. The words are written where
 * they are shown. The type `DeviceClockState` lives in `shared/api/material.ts`, so that `ui` can show it.
 */
import { toMilliseconds } from "@feldspur/core/time";
import type { DeviceClockState, DeviceRow, SessionView } from "../../shared/api.ts";

/**
 * How a device's clock stands.
 *
 * @param view The session; it knows which devices need a sync, the anchors and the open suggestions.
 */
export function getDeviceClockState(device: DeviceRow, view: SessionView): DeviceClockState {
  const noOffset = { aheadOfReferenceMs: null, anchors: 0 };
  if (device.isReference) return { kind: "reference", ...noOffset };
  if (!view.devices.some((d) => d.id === device.id)) return { kind: "none", ...noOffset };
  // A clock that stood on a wrong day is off by those days too. The correction is what is added to what the clock
  // shows, hence the minus; the stored offset and a suggestion are both measured after the correction.
  const dateShiftDurationMs = toMilliseconds({ hours: 24 * device.dateShiftDays });
  if (device.offsetMs !== null) {
    const ownSourceIds = new Set(view.rows.filter((row) => row.deviceId === device.id).map((row) => row.id));
    const anchors = view.anchors.filter((a) => ownSourceIds.has(a.a.sourceId) || ownSourceIds.has(a.b.sourceId)).length;
    return { kind: "synced", aheadOfReferenceMs: device.offsetMs - dateShiftDurationMs, anchors };
  }
  const proposal = view.proposals.find((p) => p.deviceId === device.id && p.impliedOffsetMs !== null);
  if (proposal?.impliedOffsetMs != null) {
    return { kind: "proposed", aheadOfReferenceMs: proposal.impliedOffsetMs - dateShiftDurationMs, anchors: 0 };
  }
  return { kind: "unsynced", ...noOffset };
}
