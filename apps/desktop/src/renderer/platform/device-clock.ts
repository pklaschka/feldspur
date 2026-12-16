/**
 * How a device's clock stands, as every part of the UI says it: the room “Material” in the head of a device, the room
 * “Zeitachse” in the head of its track and in the table of clocks. It is read off the project's state (the session's
 * view), so it lives here and not in one of the rooms, which do not know each other. The words are written where
 * they are shown. The type `DeviceClockState` lives in `shared/api/material.ts`, so that `ui` can show it.
 */
import { toMilliseconds } from "@feldspur/core/time";
import type { DeviceClockState, DeviceView, ProposalView, SessionView } from "../../shared/api.ts";

/**
 * How a device's clock stands.
 *
 * @param sessionView The session; it knows which devices need a sync, the anchors and the open suggestions.
 */
export function getDeviceClockState(device: DeviceView, sessionView: SessionView): DeviceClockState {
  const noOffset = { aheadOfReferenceMs: null, anchors: 0 };
  if (device.isReference) return { kind: "reference", ...noOffset };
  if (!sessionView.devices.some((deviceToSync) => deviceToSync.id === device.id)) return { kind: "none", ...noOffset };
  // A clock that stood on a wrong day is off by those days too. The correction is what is added to what the clock
  // shows, hence the minus; the stored offset and a suggestion are both measured after the correction.
  const dateShiftDurationMs = toMilliseconds({ hours: 24 * device.dateShiftDays });
  if (device.offsetMs !== null) {
    const ownSourceIds = new Set(
      sessionView.sources.filter((source) => source.deviceId === device.id).map((source) => source.id),
    );
    const anchors = sessionView.anchors.filter(
      (anchor) => ownSourceIds.has(anchor.a.sourceId) || ownSourceIds.has(anchor.b.sourceId),
    ).length;
    return { kind: "synced", aheadOfReferenceMs: device.offsetMs - dateShiftDurationMs, anchors };
  }
  const proposal = findDeviceProposal(device, sessionView);
  if (proposal?.impliedOffsetMs != null) {
    return { kind: "proposed", aheadOfReferenceMs: proposal.impliedOffsetMs - dateShiftDurationMs, anchors: 0 };
  }
  return { kind: "unsynced", ...noOffset };
}

/**
 * The suggestion from the audio analysis that counts for a device: of those that say how far its clock is off, the
 * most confident, on a tie the first, as accepting several at once picks it too (`main/anchors.pickBestPerDevice`).
 *
 * @returns `null` when no such suggestion waits for the device.
 */
export function findDeviceProposal(
  device: DeviceView,
  sessionView: Pick<SessionView, "proposals">,
): ProposalView | null {
  const proposals = sessionView.proposals.filter(
    (proposal) => proposal.deviceId === device.id && proposal.impliedOffsetMs !== null,
  );
  return proposals.reduce<ProposalView | null>(
    (best, proposal) => (best && (best.confidence ?? 0) >= (proposal.confidence ?? 0) ? best : proposal),
    null,
  );
}
