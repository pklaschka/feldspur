/**
 * What the set anchors of a session say beyond their two ends: the moment they tie, and the device whose clock they
 * set. Pure functions over the session's view.
 */
import type { AnchorRow, DeviceRow, SessionView } from "../../../shared/api.ts";

/**
 * The moment an anchor ties, as the axis counts it: its point in the first of its files that has a position.
 *
 * @returns `null` when neither file has a position.
 */
export function findAnchorPlainDateTimeMs(anchor: AnchorRow, view: Pick<SessionView, "rows">): number | null {
  for (const end of [anchor.a, anchor.b]) {
    const row = view.rows.find((candidate) => candidate.id === end.sourceId);
    if (row?.startPlainDateTimeMs != null) return row.startPlainDateTimeMs + end.atMediaMs;
  }
  return null;
}

/**
 * The device whose clock an anchor sets: of the devices of its two files, the one that is not the reference clock.
 * Where neither is (a chain of anchors), the device of the second file, which is the one an anchor is set for.
 *
 * @returns `null` when that file belongs to no device of the session.
 */
export function findAnchoredDevice(
  anchor: AnchorRow,
  view: Pick<SessionView, "rows" | "allDevices">,
): DeviceRow | null {
  const findDeviceOfSource = (sourceId: string) => {
    const deviceId = view.rows.find((row) => row.id === sourceId)?.deviceId;
    return view.allDevices.find((device) => device.id === deviceId) ?? null;
  };
  const firstDevice = findDeviceOfSource(anchor.a.sourceId);
  const secondDevice = findDeviceOfSource(anchor.b.sourceId);
  if (secondDevice?.isReference) return firstDevice;
  return secondDevice;
}

/** The first set anchor that sets the clock of a device; `null` when none does. */
export function findDeviceAnchor(view: Pick<SessionView, "rows" | "allDevices" | "anchors">, deviceId: string) {
  return view.anchors.find((anchor) => findAnchoredDevice(anchor, view)?.id === deviceId) ?? null;
}
