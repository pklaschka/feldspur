/**
 * What the set anchors of a session say beyond their two ends: the moment they tie, and the device whose clock they
 * set. Pure functions over the session's view.
 */
import type { PlainDateTimeMs } from "@feldspur/core/time";
import type { AnchorView, DeviceView, SessionView } from "../../../shared/api.ts";

/**
 * The moment an anchor ties, as the axis counts it: its point in the first of its files that has a position.
 *
 * @returns `null` when neither file has a position.
 */
export function findAnchorPlainDateTimeMs(
  anchor: AnchorView,
  view: Pick<SessionView, "sources">,
): PlainDateTimeMs | null {
  for (const end of [anchor.a, anchor.b]) {
    const source = view.sources.find((candidate) => candidate.id === end.sourceId);
    if (source?.startPlainDateTimeMs != null) return source.startPlainDateTimeMs + end.atMediaMs;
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
  anchor: Pick<AnchorView, "a" | "b">,
  view: Pick<SessionView, "sources" | "allDevices">,
): DeviceView | null {
  const findDeviceOfSource = (sourceId: string) => {
    const deviceId = view.sources.find((source) => source.id === sourceId)?.deviceId;
    return view.allDevices.find((device) => device.id === deviceId) ?? null;
  };
  const firstDevice = findDeviceOfSource(anchor.a.sourceId);
  const secondDevice = findDeviceOfSource(anchor.b.sourceId);
  if (secondDevice?.isReference) return firstDevice;
  return secondDevice;
}

/**
 * The first set anchor that sets the clock of a device; `null` when none does. A device with several anchors leads to
 * the first; the others are reached at their marks on the axis.
 */
export function findDeviceAnchor(
  view: Pick<SessionView, "sources" | "allDevices" | "anchors">,
  deviceId: string,
): AnchorView | null {
  return view.anchors.find((anchor) => findAnchoredDevice(anchor, view)?.id === deviceId) ?? null;
}

/** Whether another set anchor sets the clock of the same device, which then stays synced without this one. */
export function hasOtherAnchorForSameDevice(
  anchor: AnchorView,
  view: Pick<SessionView, "sources" | "allDevices" | "anchors">,
): boolean {
  const deviceId = findAnchoredDevice(anchor, view)?.id;
  if (deviceId === undefined) return false;
  return view.anchors.some((other) => other.id !== anchor.id && findAnchoredDevice(other, view)?.id === deviceId);
}
