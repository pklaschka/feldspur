/**
 * How a device's clock stands, as every part of the UI says it: the room “Material” in the head of a device, the room
 * “Zeitachse” in the head of its track and in the table of clocks. It is read off the project's state (the session's
 * view), so it lives here and not in one of the rooms, which do not know each other. The words are written where
 * they are shown. The type `DeviceClockState` lives in `shared/api/clocks.ts`, so that `ui` can show it.
 */
import { toMilliseconds } from "@feldspur/core/time";
import type { AnchorView, DeviceClockState, DeviceView, ProposalView, SessionView } from "../../shared/api/index.ts";

/**
 * How a device's clock stands.
 *
 * @param sessionView The session; it knows which devices need a sync, the anchors and the open suggestions.
 */
export function getDeviceClockState(device: DeviceView, sessionView: SessionView): DeviceClockState {
  const noOffset = { aheadOfReferenceMs: null, anchorCount: 0 };
  if (device.isReference) return { kind: "reference", ...noOffset };
  if (!sessionView.devices.some((deviceToSync) => deviceToSync.id === device.id)) return { kind: "none", ...noOffset };
  // A clock that stood on a wrong day is off by those days too. The correction is what is added to what the clock
  // shows, hence the minus; the stored offset and a suggestion are both measured after the correction.
  const dateShiftDurationMs = toMilliseconds({ days: device.dateShiftDays });
  if (device.offsetMs !== null) {
    // The anchors that set this clock; one that measures another device against a file of this one does not count.
    const anchorCount = sessionView.anchors.filter(
      (anchor) => findAnchoredDevice(anchor, sessionView)?.id === device.id,
    ).length;
    return { kind: "synced", aheadOfReferenceMs: device.offsetMs - dateShiftDurationMs, anchorCount };
  }
  const proposal = findDeviceProposal(device, sessionView);
  return proposal ? getProposedClockState(device, proposal) : { kind: "unsynced", ...noOffset };
}

/**
 * What a suggestion says of a device's clock. Beside an offset that is only an estimate the table of clocks shows it
 * too, though the clock itself then counts as synced.
 *
 * @param proposal The suggestion that counts for the device (`findDeviceProposal`).
 */
export function getProposedClockState(device: DeviceView, proposal: ProposalView): DeviceClockState {
  const aheadOfReferenceMs = (proposal.anchorOffsetMs ?? 0) - toMilliseconds({ days: device.dateShiftDays });
  return { kind: "proposed", aheadOfReferenceMs, anchorCount: 0 };
}

/**
 * The suggestion from the audio analysis that counts for a device: of those that say how far its clock is off, the
 * most confident, on a tie the first, as accepting several at once picks it too (`main/anchors.pickBestPerDevice`).
 *
 * An offset typed or from an announced time is an estimate, which a suggestion may replace; a clock measured by an
 * anchor needs none.
 *
 * @returns `null` when no such suggestion waits for the device.
 */
export function findDeviceProposal(
  device: DeviceView,
  sessionView: Pick<SessionView, "proposals">,
): ProposalView | null {
  if (device.isReference || device.offsetBasis === "anchor") return null;
  const proposals = sessionView.proposals.filter(
    (proposal) => proposal.deviceId === device.id && proposal.anchorOffsetMs !== null,
  );
  return proposals.reduce<ProposalView | null>(
    (best, proposal) => (best && (best.confidence ?? 0) >= (proposal.confidence ?? 0) ? best : proposal),
    null,
  );
}

/**
 * The device whose clock an anchor sets: the one whose offset follows from it (`DeviceView.offsetAnchorId`). An anchor
 * that sets no clock (another one does already) belongs to the device of its two files that is not the reference
 * clock; where neither is, to that of the second file, which is the one an anchor is set for.
 *
 * @returns `null` when that file belongs to no device of the session.
 */
export function findAnchoredDevice(
  anchor: Pick<AnchorView, "id" | "a" | "b">,
  sessionView: Pick<SessionView, "sources" | "allDevices">,
): DeviceView | null {
  const findDeviceOfSource = (sourceId: string) => {
    const deviceId = sessionView.sources.find((source) => source.id === sourceId)?.deviceId;
    return sessionView.allDevices.find((device) => device.id === deviceId) ?? null;
  };
  const firstDevice = findDeviceOfSource(anchor.a.sourceId);
  const secondDevice = findDeviceOfSource(anchor.b.sourceId);
  if (firstDevice?.offsetAnchorId === anchor.id || secondDevice?.isReference) return firstDevice;
  return secondDevice;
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
