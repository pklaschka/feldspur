/**
 * What the set anchors of a session say beyond their two ends: the moment they tie, and the device whose clock they
 * set (`findAnchoredDevice`, in `renderer/model`, since the state of a clock counts its anchors by it). Pure functions over
 * the session's view.
 */
import type { PlainDateTimeMs } from "@feldspur/core/time";
import type { AnchorView, SessionView } from "../../../../shared/api/index.ts";
import { findAnchoredDevice } from "../../../model/index.ts";

/** The name of one of an anchor's two ends, as `AnchorView` holds them: `a` in the first file, `b` in the second. */
export type AnchorEndName = keyof Pick<AnchorView, "a" | "b">;

/**
 * The moment an anchor ties, as the axis counts it: its point in the first of its files that has a position.
 *
 * @returns `null` when neither file has a position.
 */
export function findAnchorPlainDateTimeMs(
  anchor: AnchorView,
  sessionView: Pick<SessionView, "sources">,
): PlainDateTimeMs | null {
  for (const end of [anchor.a, anchor.b]) {
    const source = sessionView.sources.find((candidate) => candidate.id === end.sourceId);
    if (source?.startPlainDateTimeMs != null) return source.startPlainDateTimeMs + end.atMediaMs;
  }
  return null;
}

/** Whether another set anchor sets the clock of the same device, which then stays synced without this one. */
export function hasOtherAnchorForSameDevice(
  anchor: AnchorView,
  sessionView: Pick<SessionView, "sources" | "allDevices" | "anchors">,
): boolean {
  const deviceId = findAnchoredDevice(anchor, sessionView)?.id;
  if (deviceId === undefined) return false;
  return sessionView.anchors.some(
    (other) => other.id !== anchor.id && findAnchoredDevice(other, sessionView)?.id === deviceId,
  );
}

/**
 * The first set anchor that sets the clock of a device; `null` when none does. A device with several anchors leads to
 * the first; the others are reached at their marks on the axis.
 */
export function findDeviceAnchor(
  sessionView: Pick<SessionView, "sources" | "allDevices" | "anchors">,
  deviceId: string,
): AnchorView | null {
  return sessionView.anchors.find((anchor) => findAnchoredDevice(anchor, sessionView)?.id === deviceId) ?? null;
}

/** Whether an anchor was set by hand (“Anker setzen”) rather than accepted from a suggestion. */
export function isSetByHand(anchor: AnchorView): boolean {
  return anchor.kind === "manual";
}
